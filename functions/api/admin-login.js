const encoder = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function sign(value, secret) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
}
function safeEqual(a,b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let diff=x.length^y.length; for(let i=0;i<Math.max(x.length,y.length);i++) diff|=(x[i]||0)^(y[i]||0);
  return diff===0;
}
export async function onRequestPost({request,env}) {
  const headers={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
  if(!env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return Response.json({error:"admin_secrets_missing"},{status:503,headers});
  const origin=request.headers.get("Origin");
  if(origin && origin!==new URL(request.url).origin) return Response.json({error:"forbidden"},{status:403,headers});
  let body; try { if(Number(request.headers.get("content-length")||0)>2048) throw 0; body=await request.json(); } catch { return Response.json({error:"bad_request"},{status:400,headers}); }
  const supplied=typeof body.password==="string"?body.password:"";
  const [a,b]=await Promise.all([crypto.subtle.digest("SHA-256",encoder.encode(supplied)),crypto.subtle.digest("SHA-256",encoder.encode(env.ADMIN_PASSWORD))]);
  if(!safeEqual(b64(a),b64(b))) return Response.json({error:"invalid_password"},{status:401,headers});
  const payload=b64(encoder.encode(JSON.stringify({exp:Date.now()+8*60*60*1000})));
  const signature=await sign(payload,env.ADMIN_SESSION_SECRET);
  return new Response(JSON.stringify({ok:true}),{status:200,headers:{...headers,"set-cookie":`lab_admin=${payload}.${signature}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`}});
}
