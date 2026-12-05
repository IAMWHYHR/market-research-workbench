import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  type Evidence,
  type ReviewView,
  ReviewViewSchema,
  SnapshotListSchema,
} from "../contracts/review.js";
import "./style.css";

type SnapshotOption = {
  snapshotId: string;
  version: number;
  date: string;
  market: string;
  simulated: true;
};
const optionKey = (item: SnapshotOption) =>
  `${item.snapshotId}@${item.version}`;
const statuses = {
  available: "可用",
  missing_data: "数据缺失",
  no_comparison: "无可用对比快照",
  zero_baseline: "前序值为零，无法计算相对变化",
};

function display(item: Evidence | undefined) {
  if (!item) return "数据缺失";
  if (item.value === null) return statuses[item.status];
  return `${item.unit === "%" || item.unit === "个百分点" ? item.value.toFixed(2) : item.value.toLocaleString("zh-CN")} ${item.unit}`;
}

function App() {
  const [options, setOptions] = useState<SnapshotOption[]>([]);
  const [selected, setSelected] = useState("");
  const [view, setView] = useState<ReviewView | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    void fetch("/api/snapshots", {
      signal: controller.signal,
      cache: attempt > 0 ? "reload" : "default",
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            "读取支持日期失败，请检查数据库是否启动并已执行 db:setup。",
          );
        const items = SnapshotListSchema.parse(await response.json());
        if (controller.signal.aborted) return;
        setOptions(items);
        setSelected((previous) =>
          items.some((item) => optionKey(item) === previous)
            ? previous
            : items[0]
              ? optionKey(items[0])
              : "",
        );
        if (items.length === 0)
          setError("暂无样本，请先执行 npm run db:setup。");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("读取支持日期失败，请检查服务、数据库与样本导入状态。");
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    const [id, version] = selected.split("@");
    setView(null);
    setError("");
    void fetch(
      `/api/snapshots/${encodeURIComponent(id ?? "")}?version=${version}`,
      { signal: controller.signal, cache: attempt > 0 ? "reload" : "default" },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("snapshot_read_failed");
        const result = ReviewViewSchema.parse(await response.json());
        if (!controller.signal.aborted) setView(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("读取所选快照失败，没有自动替换日期。请重试或检查数据库。");
      });
    return () => controller.abort();
  }, [selected, attempt]);

  const find = (metric: Evidence["metric"], subject = "market") =>
    view?.evidence.find(
      (item) => item.metric === metric && item.subject === subject,
    );
  return (
    <main>
      <header>
        <p>MARKET RESEARCH WORKBENCH</p>
        <h1>个人市场研究与复盘工作台</h1>
        <p className="badge">模拟样本，非真实行情</p>
      </header>
      <div className="workspace">
        <section>
          <h2>日期与历史</h2>
          <label htmlFor="review-date">选择快照日期</label>
          <select
            id="review-date"
            value={selected}
            disabled={options.length === 0}
            onChange={(event) => {
              setView(null);
              setSelected(event.target.value);
            }}
          >
            {options.length === 0 && <option value="">等待样本</option>}
            {options.map((item) => (
              <option key={optionKey(item)} value={optionKey(item)}>
                {item.date} · v{item.version}
              </option>
            ))}
          </select>
          <p>日期只代表固定样本标签，未核对真实交易日历。</p>
          <h3>已保存报告</h3>
          <p>报告保存与历史尚未接入。</p>
        </section>
        <section>
          <h2>数据与复盘报告</h2>
          {error && (
            <div role="alert">
              <p>{error}</p>
              <button
                type="button"
                onClick={() => setAttempt((value) => value + 1)}
              >
                重试读取
              </button>
            </div>
          )}
          {!error && !view && <p role="status">正在读取快照…</p>}
          {view && (
            <>
              <h3>
                {view.snapshot.date} · {view.snapshot.market}
              </h3>
              <p>{view.snapshot.scope} · 不代表全 A 股</p>
              <dl className="metrics">
                {(
                  ["advancing", "declining", "unchanged", "amount"] as const
                ).map((metric) => (
                  <div key={metric}>
                    <dt>{find(metric)?.label}</dt>
                    <dd>{display(find(metric))}</dd>
                  </div>
                ))}
              </dl>
              <h3>与前序快照对比</h3>
              <p>
                {view.comparison
                  ? `${view.comparison.date} · v${view.comparison.version}`
                  : "无可用对比快照"}
              </p>
              <p>
                成交额变化：<strong>{display(find("amount_change"))}</strong>
              </p>
              <table>
                <caption>板块涨跌幅与变化</caption>
                <thead>
                  <tr>
                    <th>板块</th>
                    <th>当日涨跌幅</th>
                    <th>较前序变化</th>
                  </tr>
                </thead>
                <tbody>
                  {view.snapshot.sectors.map((sector) => (
                    <tr key={sector.id}>
                      <th scope="row">{sector.name}</th>
                      <td>{display(find("sector_change", sector.id))}</td>
                      <td>
                        {display(find("sector_change_difference", sector.id))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <details>
                <summary>数据来源与时间</summary>
                <p>来源：{view.snapshot.source.label}（synthetic）</p>
                <p>
                  快照：{view.snapshot.id} · v{view.snapshot.version}
                </p>
                <p>数据时间：{view.snapshot.dataAt}</p>
                <p>数据库首次导入：{view.snapshot.importedAt}（UTC）</p>
                <p>
                  计数单位：家；成交额：亿元；板块原始涨跌幅：基点（100 基点 =
                  1%）。
                </p>
              </details>
              <details>
                <summary>查看程序计算依据（{view.evidence.length} 条）</summary>
                {view.evidence.map((item) => (
                  <article className="evidence" key={item.id}>
                    <h4>
                      {item.label}：{display(item)}
                    </h4>
                    <code>{item.id}</code>
                    <p>公式版本：{item.formulaVersion}</p>
                    <ul>
                      {item.sources.map((source) => (
                        <li key={`${source.snapshotId}@${source.version}`}>
                          {source.date} · {source.snapshotId} · v
                          {source.version}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </details>
            </>
          )}
        </section>
        <section>
          <h2>研究 Agent</h2>
          <p>计划调用链：Pi → MCP 客户端 → stdio 服务端 → 只读依据。</p>
          <p>尚未连接模型，不会产生模型费用。</p>
          <p>当前展示的是程序计算的数据依据，不是模型复盘报告。</p>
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
