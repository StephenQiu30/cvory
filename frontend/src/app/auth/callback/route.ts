// The popup never receives application tokens. Keep the callback free of external resources.
export function GET() {
  return new Response(
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>简序</title>
<body>请返回简序继续。<script>
const query=new URLSearchParams(location.search);
history.replaceState(null,"",location.pathname);
const state=query.get("state");
if(state){
 const channel=new BroadcastChannel("cvory:"+state);
 channel.postMessage({code:query.get("code")});
 channel.close();
}
window.close();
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
