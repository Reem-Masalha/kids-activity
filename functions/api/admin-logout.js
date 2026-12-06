export async function onRequestPost({request}) {
  const origin=request.headers.get("Origin");
  if(origin && origin!==new URL(request.url).origin) return new Response(null,{status:403});
  return new Response(JSON.stringify({ok:true}),{status:200,headers:{"content-type":"application/json","cache-control":"no-store","set-cookie":"lab_admin=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0"}});
}
