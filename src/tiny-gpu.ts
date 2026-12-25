// The TypeScript DOM library includes GPUDevice but omits these WebGPU namespaces.
declare const GPUBufferUsage: { STORAGE: number; COPY_SRC: number; COPY_DST: number; MAP_READ: number }
declare const GPUMapMode: { READ: number }
// One workgroup per token. Offsets in floats, relative to the verified GGUF tensor area.
// The 17 dispatches share the KV cache and greedy token IDs without CPU readback.
const shader = `
struct State {
  step: u32,
  ids: array<u32,16>,
  keys: array<f32,2720>,
  vals: array<f32,2720>
}
@group(0) @binding(0) var<storage,read> w: array<f32>;
@group(0) @binding(1) var<storage,read_write> state: State;

var<workgroup> x: array<f32,64>;
var<workgroup> z: array<f32,64>;
var<workgroup> q: array<f32,64>;
var<workgroup> f: array<f32,172>;
var<workgroup> logits: array<f32,512>;
var<workgroup> stepIndex:u32;
var<workgroup> tokenIndex:u32;

fn project(base:u32)->f32 {
  var sum=0.0;
  for(var j=0u;j<64u;j++){sum+=w[base+j]*z[j];}
  return sum;
}
fn norm(base:u32,i:u32){
  workgroupBarrier();
  var sum=0.0;
  for(var j=0u;j<64u;j++){sum+=x[j]*x[j];}
  z[i]=x[i]*inverseSqrt(sum/64.0+0.00001)*w[base+i];
  workgroupBarrier();
}
fn rotated(base:u32,i:u32,pos:u32)->f32{
  let theta=f32(pos)/pow(10.0,f32((i%8u)/2u));
  let signum=select(-1.0,1.0,i%2u==1u);
  return cos(theta)*project(base+64u*i)+signum*sin(theta)*project(base+64u*(i^1u));
}
@compute @workgroup_size(64)
fn main(@builtin(local_invocation_index) i:u32){
  if(i==0u){
    stepIndex=state.step;
    tokenIndex=1u;
    if(stepIndex==1u){ tokenIndex=403u; }
    if(stepIndex>=2u){ tokenIndex=state.ids[stepIndex-2u]; }
  }
  workgroupBarrier();
  let pos=stepIndex;
  x[i]=w[tokenIndex*64u+i];
  for(var l=0u;l<5u;l++){
    let base=65600u+l*45440u;
    norm(base+12288u,i);
    q[i]=rotated(base,i,pos);
    if(i<32u){
      let at=(l*17u+pos)*32u+i;
      state.keys[at]=rotated(base+4096u,i,pos);
      state.vals[at]=project(base+6144u+i*64u);
    }
    storageBarrier();
    workgroupBarrier();
    let start=l*544u+(i/16u)*8u;
    var scores:array<f32,17>;
    var maximum=-1e30;
    for(var t=0u;t<=pos;t++){
      var sum=0.0;
      for(var j=0u;j<8u;j++){
        sum+=q[(i/8u)*8u+j]*state.keys[start+t*32u+j];
      }
      scores[t]=sum*inverseSqrt(8.0);
      maximum=max(maximum,scores[t]);
    }
    var total=0.0;
    var value=0.0;
    for(var t=0u;t<=pos;t++){
      let s=exp(scores[t]-maximum);
      total+=s;
      value+=s*state.vals[start+t*32u+i%8u];
    }
    z[i]=value/total;
    workgroupBarrier();
    x[i]+=project(base+8192u+i*64u);
    norm(base+45376u,i);
    for(var j=i;j<172u;j+=64u){
      let gate=project(base+12352u+j*64u);
      f[j]=gate*project(base+34368u+j*64u)/(1.0+exp(-gate));
    }
    workgroupBarrier();
    var delta=0.0;
    for(var j=0u;j<172u;j++){delta+=f[j]*w[base+23360u+i*172u+j];}
    x[i]+=delta;
  }
  norm(32768u,i);
  if(pos>0u){
    for(var j=i;j<512u;j+=64u){logits[j]=project(32832u+j*64u);}
  }
  workgroupBarrier();
  if(i==0u){
    if(pos>0u){
      var best=0u;
      for(var j=1u;j<512u;j++){ if(logits[j]>logits[best]){best=j;} }
      state.ids[pos-1u]=best;
    }
    state.step=pos+1u;
  }
}`

export async function tinyGPU(weights: Float32Array, signal: AbortSignal, adapter: GPUAdapter) {
  const fallback = adapter.info?.isFallbackAdapter ?? null
  const device = await adapter.requestDevice()
  const close = () => device.destroy()
  signal.addEventListener('abort', close, { once: true })
  try {
    signal.throwIfAborted()
    const module = device.createShaderModule({ code: shader })
    const pipeline = await device.createComputePipelineAsync({
      layout: 'auto',
      compute: { module, entryPoint: 'main' },
    })
    const w = device.createBuffer({
      size: weights.byteLength,
      usage: GPUBufferUsage.STORAGE,
      mappedAtCreation: true,
    })
    new Float32Array(w.getMappedRange()).set(weights)
    w.unmap()
    const state = device.createBuffer({
      size: 4 * (17 + 5440),
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST,
    })
    const output = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    })
    const group = device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: w } },
        { binding: 1, resource: { buffer: state } },
      ],
    })
    const run = async () => {
      signal.throwIfAborted()
      const encoder = device.createCommandEncoder()
      encoder.clearBuffer(state)
      const pass = encoder.beginComputePass()
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, group)
      for (let i = 0; i < 17; i++) pass.dispatchWorkgroups(1)
      pass.end()
      encoder.copyBufferToBuffer(state, 4, output, 0, 64)
      device.queue.submit([encoder.finish()])
      await output.mapAsync(GPUMapMode.READ)
      const ids = Array.from(new Uint32Array(output.getMappedRange()))
      output.unmap()
      return ids
    }
    return { run, close, fallback }
  } catch (error) {
    close()
    throw error
  }
}
