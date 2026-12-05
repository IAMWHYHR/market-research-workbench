import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  return (
    <main>
      <header>
        <p>MARKET RESEARCH WORKBENCH</p>
        <h1>个人市场研究与复盘工作台</h1>
        <p>工程骨架 · 功能尚未接入</p>
      </header>
      <div className="workspace">
        <section>
          <h2>日期与历史</h2>
          <p>下一切片将接入版本化模拟快照。</p>
        </section>
        <section>
          <h2>数据与复盘报告</h2>
          <p>程序计算事实，模型解释变化。报告将保留当时的来源与依据。</p>
        </section>
        <section>
          <h2>研究 Agent</h2>
          <p>计划调用链：Pi → MCP 客户端 → stdio 服务端 → 只读依据。</p>
          <p>尚未连接模型，不会产生模型费用。</p>
        </section>
      </div>
    </main>
  );
}
const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
