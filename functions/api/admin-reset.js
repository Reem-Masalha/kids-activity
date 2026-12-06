const enc=new TextEncoder();
function unb64(s){s=s.replace(/-/g,"+").replace(/_/g,"/");return Uint8Array.from(atob(s+"=".repeat((4-s.length%4)%4)),c=>c.charCodeAt(0))}
async function valid(token,secret){try{const [p,s]=token.split(".");const k=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);if(!await crypto.subtle.verify("HMAC",k,unb64(s),enc.encode(p)))return false;const d=JSON.parse(new TextDecoder().decode(unb64(p)));return Number.isFinite(d.exp)&&d.exp>Date.now()}catch{return false}}
export async function onRequestPost({request,env}){
 const h={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
 if(!env.ADMIN_SESSION_SECRET||!env.ANALYTICS_DB)return Response.json({error:"not_configured"},{status:503,headers:h});
 if(request.headers.get("Origin")!==new URL(request.url).origin)return Response.json({error:"forbidden"},{status:403,headers:h});
 const m=(request.headers.get("Cookie")||"").match(/(?:^|;\s*)lab_admin=([^;]+)/);
 if(!m||!await valid(m[1],env.ADMIN_SESSION_SECRET))return Response.json({error:"unauthorized"},{status:401,headers:h});
 try{const r=await env.ANALYTICS_DB.prepare("DELETE FROM events").run();return Response.json({success:true,deleted:r.meta?.changes??0},{headers:h})}
 catch{return Response.json({error:"reset_failed"},{status:503,headers:h})}
}