"""Offline replay for transfer-protocol.md. Only source study data, never private measurements."""
from collections import Counter, defaultdict
import json
from math import sqrt
from pathlib import Path
from statistics import mean, median
import sys


def identity(row, fields):
    return tuple(row[k] for k in fields.split())


def point(row, depth):
    values = [p['tps'] for p in row['points'] if p['depth'] == depth]
    return values[0] if len(values) == 1 else None


def transfers(rows, depth):
    solo = [r for r in rows if r['count'] == 1 and not r['cpuExperts']]
    eligible = [r for r in solo if r['paramsB'] >= 20 and point(r, depth)]
    by_gpu = Counter(r['gpu'] for r in eligible)
    host = 'gpu cpu ram driver threads'
    key = 'model gguf sizeGiB quant'
    small = defaultdict(list)
    peers = defaultdict(list)
    for r in solo:
        if r['quant'] == 'Q4_K_M' and point(r, 0):
            small[identity(r, host), r['model']].append(r)
    for r in eligible:
        peers[identity(r, key)].append(r)

    def anchors(r):
        groups = [small[identity(r, host), m] for m in ('Qwen3.5 4B', 'Qwen3.5 9B')]
        if all(len(g) == 1 for g in groups):
            return [g[0] for g in groups]

    results = []
    excluded = []
    for target in eligible:
        local = anchors(target)
        cohort = peers[identity(target, key)]
        counts = Counter(r['gpu'] for r in cohort)
        if not local or counts[target['gpu']] != 1:
            excluded.append((target, 'Missing or ambiguous small anchors' if not local else 'Duplicate target'))
            continue
        estimates = []
        for other in cohort:
            if other['gpu'] == target['gpu'] or counts[other['gpu']] != 1:
                continue
            pair = anchors(other)
            if not pair or any(identity(a, key) != identity(b, key) for a, b in zip(local, pair)):
                continue
            a, b = [point(x, 0) / point(y, 0) for x, y in zip(local, pair)]
            speed = point(other, depth)
            estimates.append((speed * sqrt(a * b), speed * b, speed))
        if len(estimates) >= 3:
            values = [median(group) for group in zip(*estimates)]
            actual = point(target, depth)
            results.append((target, len(estimates), actual, values,
                            [abs(v / actual - 1) * 100 for v in values]))
        else:
            excluded.append((target, f'Only {len(estimates)} eligible peer(s)'))
    return by_gpu, results, excluded


def mobile_pairs(rows, *, match_session=False):
    key = 'device cpu version prompt quant threads model engine'
    if match_session:
        key += ' trial date'
    randomized = [r for r in rows if r['protocol'] == 'config-randomized' and
                  (not match_session or (r['trial'] is not None and r['date'] is not None))]
    groups = defaultdict(list)
    for row in randomized:
        groups[identity(row, key), row['backend']].append(row['tps'])
    requested = Counter()
    pairs = defaultdict(list)
    for row in randomized:
        if row['backend'] not in ('OpenCL', 'Vulkan'):
            continue
        setting = row['backend'], row['quant']
        requested[setting] += 1
        k = identity(row, key)
        cpu = groups[k, 'CPU']
        if len(cpu) == len(groups[k, row['backend']]) == 1:
            pairs[setting].append((row, cpu[0], row['tps'] / cpu[0]))
    return requested, pairs


def report(cuda, phones):
    text = [
        '# Cross-model transfer to a held-out GPU product',
        '',
        '[Frozen specification](https://github.com/DissidentAI/SiliconFit/blob/40872727223a2de34830a3db257ca6f33b838fa5/research/gpu/transfer-protocol.md) · [Source data and limitations](README.md)',
        '',
        'Derived from [Local LLM Advisor](https://localllmadvisor.com) CUDA benchmarks under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each prediction uses measurements of the same large workload on at least three other GPU products. The held-out card contributes only its small Qwen anchors. A target without sufficiently matched peers or anchors gets no prediction.',
        '',
        'All errors are absolute percentages. Macro means give equal weight to each evaluated GPU product. Tables below include every eligible product and every prediction. Do not apply this retrospective result to new models, arbitrary devices or unmatched settings.',
    ]
    for depth in [0, 4096]:
        available, results, excluded = transfers(cuda, depth)
        counts = Counter(r['gpu'] for r, *_ in results)
        text.extend(['', f'## Depth {depth:,}', '',
                     f'{len(results)} of {sum(available.values())} candidate profiles. {len(counts)} of {len(available)} GPU labels.', '',
                     '| Method | Mean | Median | Worst | Macro mean |', '|---|---:|---:|---:|---:|'])
        for i, method in enumerate(['4B and 9B', '9B only', 'Peer median']):
            errors = [e[i] for *_, e in results]
            macro = mean(mean(e[i] for r, *_, e in results if r['gpu'] == g) for g in counts)
            text.append(f'| {method} | {mean(errors):.2f} | {median(errors):.2f} | {max(errors):.2f} | {macro:.2f} |')
        text.extend(['', 'Evaluated / available by GPU product. ' + ', '.join(
            f'{gpu} {counts[gpu]}/{n}' for gpu, n in sorted(available.items())) + '.', '',
            '| Target GPU | Large model | Quant | Peers | Measured tok/s | Both | 9B only | Unscaled | Both error |',
            '|---|---|---|---:|---:|---:|---:|---:|---:|'])
        for r, n, actual, (two, one, raw), errors in results:
            text.append(f"| {r['gpu']} | {r['model']} | {r['quant']} | {n} | {actual:.2f} | {two:.2f} | {one:.2f} | {raw:.2f} | {errors[0]:.2f} |")
        text.extend(['', '### Excluded targets at depth ' + str(depth), '',
                     '| GPU | Model | Quant | Reason |','|---|---|---|---|'])
        for row, why in excluded:
            text.append(f"| {row['gpu']} | {row['model']} | {row['quant']} | {why} |")
    text.extend(['', 'The primary analysis excludes any ambiguous repeated setting. After inspecting coverage, a second analysis additionally matches session number and date, allowing repeated settings in different sessions. The same measurements can appear in both analyses.'])
    for by_session in (False, True):
        total, pairs = mobile_pairs(phones, match_session=by_session)
        text.extend(['', '## Matched Android request settings' if not by_session else '## Post-hoc sensitivity analysis by session', '',
                     'Adapted with ratios from [edgemodels](../../docs/mobile-results.md) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Randomized Qwen3-1.7B sessions only. A value over 1 indicates a faster overall decode rate than the same phone configuration with a CPU request. Successful tests only. GPU placement is unconfirmed. Results for one device can appear in several pairs and groups.',
                     '', '| Request | Quant | Pairs | Unmatched | Phone labels | Wins | Median ratio | Median by phone |', '|---|---|---:|---:|---:|---:|---:|---:|'])
        for (backend, quant), n in sorted(total.items()):
            matched = pairs[backend, quant]
            device = defaultdict(list)
            for row, _, ratio in matched:
                device[row['device']].append(ratio)
            rates = [value for _, _, value in matched]
            text.append(f'| {backend} | {quant} | {len(rates)} | {n-len(rates)} | {len(device)} | {sum(x>1 for x in rates)} | {median(rates):.2f} | {median(map(median,device.values())):.2f} |')
        text.extend(['', '| Phone | Session | Request | Quant | Threads | CPU tok/s | Requested tok/s | Ratio |', '|---|---:|---|---|---:|---:|---:|---:|'])
        for group in sorted(pairs):
            for r, cpu, ratio in pairs[group]:
                text.append(f"| {r['device']} | {r['trial']} | {r['backend']} | {r['quant']} | {r['threads']} | {cpu:.2f} | {r['tps']:.2f} | {ratio:.2f} |")
    return '\n'.join(text)+'\n'


if __name__ == '__main__':
    folder = Path(__file__).resolve().parent
    data = folder.parents[1] / 'src/data'
    output = report(*(json.loads((data / name).read_text())['rows'] for name in ['cuda.json', 'mobile-results.json']))
    target = folder / 'transfer.md'
    cases = json.loads((data / 'cuda.json').read_text())['rows']
    audit = {}
    for depth in (0, 4096):
        for row, n, observed, (both, one, raw), _ in transfers(cases, depth)[1]:
            key = '|'.join([row['gpu'],row['gguf'],str(depth)])
            if key in audit:
                raise ValueError('ambiguous transfer key')
            audit[key] = dict(peers=n, actual=observed, estimate=round(both, 2),
                              single=round(one, 2), unscaled=round(raw, 2))
    table = data / 'transfer.json'
    snapshot = json.dumps(audit, sort_keys=True, indent=2)+'\n'
    if sys.argv[1:] == ['--check']:
        if table.read_text() != snapshot:
            raise SystemExit('Unexpected change in UI transfer estimates')
        if target.read_text() != output:
            raise SystemExit('Unexpected change to held-out results')
    elif not sys.argv[1:]:
        target.write_text(output)
        table.write_text(snapshot)
    else:
        raise SystemExit('Usage: transfer.py [--check]')
