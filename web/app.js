const statusNode = document.querySelector("#status");

async function checkHealth() {
  try {
    const response = await fetch("/api/health", {
      headers: { accept: "application/json" }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    statusNode.textContent = `الخادم يعمل: ${data.service ?? "sal-gate-api"}`;
    statusNode.className = "ok";
  } catch (error) {
    statusNode.textContent =
      "لا يوجد اتصال بخادم API. شغّل Worker محليًا أولًا (راجع docs/WEB_STACK.md).";
    statusNode.className = "error";
    statusNode.title = String(error);
  }
}

checkHealth();
