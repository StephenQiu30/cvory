// The popup never receives application tokens. Keep the callback free of external resources.
export function GET() {
  return new Response(
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>简序</title>
<body>请返回简序继续。<script>
const query=new URLSearchParams(location.search || location.hash.slice(1));
history.replaceState(null,"",location.pathname);
const state=query.get("state");
// BroadcastChannel is origin-scoped. Only switch between same-port loopback aliases.
const host=location.hostname;
const target=state?.startsWith("L") ? "localhost" : state?.startsWith("I") ? "127.0.0.1" : null;
if(target && target!==host && (host==="localhost" || host==="127.0.0.1") && /^[A-Za-z0-9_-]{43}$/.test(state)){
 const next=new URL(location.href);
 next.hostname=target;
 next.hash=new URLSearchParams({state,code:query.get("code") || ""}).toString();
 location.replace(next.href);
} else {
if(state){
 const channel=new BroadcastChannel("cvory:"+state);
 channel.postMessage({code:query.get("code")});
 channel.close();
}
window.close();
}
</script></body></html>`,
    {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy":
          "default-src 'none'; script-src 'unsafe-inline'; frame-ancestors 'none'",
      },
    }
  );
}
