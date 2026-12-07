export async function onRequestPost({ request, env }) {
 const headers={"content-type":"application/json; charset=utf-8","cache-control":"no-store"};
 if(request.method!=="POST")return new Response(null,{status:405,headers});
 const u=new URL(request.url),origin=request.headers.get("Origin");
 if(origin!==u.origin||request.headers.get("Sec-Fetch-Site")!=="same-origin")return new Response(null,{status:403,headers});
 let b;try{const raw=await request.text();if(raw.length>2048)return new Response(null,{status:413,headers});b=JSON.parse(raw)}catch{return new Response(null,{status:400,headers})}
 const type=b?.type,session=b?.session,page=typeof b?.page==="string"?b.page.slice(0,180):"/",experiment=typeof b?.experiment==="string"?b.experiment.slice(0,80):null;
 if(!["pageview","experiment_open","location_update"].includes(type)||typeof session!=="string"||session.length<16||session.length>100)return new Response(null,{status:400,headers});
 if(/^\/?(?:admin(?:\.html)?|control-room-4d91c7\.html)(?:[/?#]|$)/i.test(page)||u.hostname!=="kids-activity.pages.dev")return new Response(null,{status:204,headers});
 const ua=request.headers.get("user-agent")||"",score=request.cf?.botManagement?.score;
 if((typeof score==="number"&&score<30)||/bot|crawler|spider|headless|lighthouse|pagespeed|preview|facebookexternalhit|whatsapp|telegrambot|discordbot|slackbot|curl|wget|python-requests/i.test(ua)||request.cf?.botManagement?.verifiedBot)return new Response(null,{status:204,headers});
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(session)),hash=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,"0")).join("");
 // City and region are derived only after the visitor explicitly grants device-location permission.
 const country=request.cf?.country||null;
 const cleanLocation=value=>typeof value==="string"?value.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,80)||null:null;
 const city=cleanLocation(b?.city);
 const region=cleanLocation(b?.region);
 if(type==="location_update"){const cleanLocation=value=>typeof value==="string"?value.replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,80)||null:null;const city=cleanLocation(b?.city),region=cleanLocation(b?.region);try{await env.ANALYTICS_DB.prepare("UPDATE events SET city = ?, region = ? WHERE session_hash = ? AND event_type = 'pageview' AND occurred_at >= datetime('now','-1 day')").bind(city,region,hash).run();return new Response(null,{status:204,headers})}catch{return new Response(JSON.stringify({error:"tracking_unavailable"}),{status:503,headers})}}const device=/tablet|ipad/i.test(ua)?"tablet":/mobile|android|iphone/i.test(ua)?"mobile":"desktop";
 let referrer=null;try{const raw=request.headers.get("referer");if(raw){const parsed=new URL(raw);if(parsed.hostname!==u.hostname)referrer=parsed.hostname.slice(0,120)}}catch{}
 try{await env.ANALYTICS_DB.prepare("INSERT INTO events (event_type,session_hash,page_path,experiment_id,country,device_type,referrer_host,city,region) VALUES (?,?,?,?,?,?,?,?,?)").bind(type,hash,page,experiment,country,device,referrer,city,region).run();return new Response(null,{status:204,headers})}catch{return new Response(JSON.stringify({error:"tracking_unavailable"}),{status:503,headers})}
}