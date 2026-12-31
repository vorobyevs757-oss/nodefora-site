// NODEFORA VENUEOS signed monthly lease. No third-party dependencies.
const encoder = new TextEncoder();
const format = (n: number) => n.toString(16).padStart(2,"0");
function b64(value: Uint8Array): string { return btoa(String.fromCharCode(...value)); }
function b64url(value: Uint8Array): string { return b64(value).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,""); }
function response(body: unknown, status = 200): Response {
 return new Response(JSON.stringify(body), {status, headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
function envKeys(name: string): Record<string,string> {
 try { const x=JSON.parse(Deno.env.get(name)||"{}"); return typeof x==="object"&&x?x:{}; } catch { return {}; }
}
async function rpc(name: string, body: object): Promise<any> {
 const url=Deno.env.get("SUPABASE_URL");
 const modern=envKeys("SUPABASE_SECRET_KEYS").default;
 const legacy=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const key=modern||legacy;
 if (!url||!key) throw Error("service unavailable");
 const headers: Record<string,string>={"apikey":key,"Content-Type":"application/json"};
 if (!modern) headers.Authorization="Bearer "+key;
 const res=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(8000)});
 if (!res.ok) throw Error("database unavailable");
 return await res.json();
}
type Stored = {kid:string,privateJwk:JsonWebKey,publicKeyPem:string};
type Signer = {kid:string,publicKeyPem:string,key:CryptoKey};
let signerPromise: Promise<Signer>|null=null;
async function signer(): Promise<Signer> {
 if(!signerPromise) signerPromise=(async()=>{
  let saved:Stored|null=await rpc("nodefora_venueos_signer_get_or_init",{});
  if(!saved){
   const pair=await crypto.subtle.generateKey({name:"RSA-PSS",modulusLength:3072,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
   const pub=new Uint8Array(await crypto.subtle.exportKey("spki",pair.publicKey));
   const kid=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",pub)),format).join("");
   const pem="-----BEGIN PUBLIC KEY-----\n"+(b64(pub).match(/.{1,64}/g)||[]).join("\n")+"\n-----END PUBLIC KEY-----\n";
   saved=await rpc("nodefora_venueos_signer_get_or_init",{p_private_jwk:await crypto.subtle.exportKey("jwk",pair.privateKey),p_public_pem:pem,p_kid:kid});
  }
  if(!saved||typeof saved.kid!=="string"||typeof saved.publicKeyPem!=="string"||!saved.privateJwk)throw Error("signer unavailable");
  const key=await crypto.subtle.importKey("jwk",saved.privateJwk,{name:"RSA-PSS",hash:"SHA-256"},false,["sign"]);
  return {kid:saved.kid,publicKeyPem:saved.publicKeyPem,key};
 })().catch(err=>{signerPromise=null;throw err});
 return signerPromise;
}
async function readBody(req:Request):Promise<any>{
 const len=Number(req.headers.get("Content-Length")||"0");
 if(len>2048||!req.body)throw Error("invalid request");
 const reader=req.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 for(;;){const next=await reader.read();if(next.done)break;size+=next.value.length;if(size>2048){await reader.cancel();throw Error("invalid request");}chunks.push(next.value);}
 const data=new Uint8Array(size);let offset=0;for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(data));
}
const keyRx=/^nf_[0-9a-f]{64}$/;
const uuidRx=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async (req:Request)=>{
 try{
  if(req.method==="GET"){
   const s=await signer();
   return response({kid:s.kid,publicKeyPem:s.publicKeyPem});
  }
  if(req.method!=="POST")return response({error:"method_not_allowed"},405);
  const apiKey=req.headers.get("apikey")||"";
  const publicKeys=[Deno.env.get("SUPABASE_ANON_KEY"),...Object.values(envKeys("SUPABASE_PUBLISHABLE_KEYS"))].filter(Boolean);
  if(!apiKey||!publicKeys.includes(apiKey))return response({error:"unauthorized"},401);
  let data:any;
  try { data=await readBody(req); } catch { return response({error:"invalid_request"},400); }
  if(!data||data.p_project!=="venueos"||typeof data.p_key!=="string"||!keyRx.test(data.p_key)||typeof data.p_installation!=="string"||!uuidRx.test(data.p_installation))
   return response({status:"invalid",access:"none"});
  const result=await rpc("nodefora_venueos_lease_authorize",{p_project:"venueos",p_key:data.p_key,p_installation:data.p_installation});
  if(result?.access==="none"||result?.access==="read_only"){
   if(typeof result.status!=="string")throw Error("invalid authorization");
   return response({status:result.status,access:result.access});
  }
  // Explicitly construct the signed protocol payload. No customer PII, private key or unvalidated SQL fields.
  const keyHash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",encoder.encode(data.p_key))),format).join("");
  const issuedAt=new Date(result?.issuedAt),validUntil=new Date(result?.validUntil);
  if(result?.schema!==1||result?.project!=="venueos"||result?.access!=="full"||!(result.status==="active"||result.status==="grace")||
    !uuidRx.test(result.licenseId||"")||result.installationId!==data.p_installation.toLowerCase()||result.keyHash!==keyHash||
    !Number.isInteger(result.terminals)||result.terminals<1||result.terminals>100||typeof result.plan!=="string"||
    !Number.isFinite(issuedAt.getTime())||!Number.isFinite(validUntil.getTime())||
    validUntil.getTime()<=issuedAt.getTime()||validUntil.getTime()>issuedAt.getTime()+30*86400000)throw Error("invalid authorization");
  const payload={schema:1,project:"venueos",licenseId:result.licenseId,installationId:result.installationId,keyHash,
   issuedAt:issuedAt.toISOString(),validUntil:validUntil.toISOString(),access:"full",terminals:result.terminals,plan:result.plan,status:result.status};
  const bytes=encoder.encode(JSON.stringify(payload));
  const s=await signer();
  const signature=new Uint8Array(await crypto.subtle.sign({name:"RSA-PSS",saltLength:32},s.key,bytes));
  return response({status:result.status,access:"full",lease:b64url(bytes)+"."+b64url(signature),kid:s.kid});
 }catch{
  // Never disclose database errors, bearer keys, private JWK or stack traces to callers.
  return response({error:"service_unavailable"},503);
 }
});
