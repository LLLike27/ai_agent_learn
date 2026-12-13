import axios from "axios";

// https://mineru.net/apiManage 页面创建
const token = "API管理页面自定创建的token";

// 批量提交 URL。单次最多 50 个，每个文件 ≤200MB、≤200 页
const { data: created } = await axios.post(
  "https://mineru.net/api/v4/extract/task/batch",
  {
    files: [
      { url: "https://cdn-mineru.openxlab.org.cn/demo/example.pdf", data_id: "demo" },
    ],
    model_version: "vlm",
    enable_formula: true,
    enable_table: true,
    language: "ch",
  },
  { headers: { Authorization: `Bearer ${token}` } },
);
if (created.code !== 0) throw new Error(created.msg);

const batchId = created.data.batch_id;
console.log("batch_id:", batchId);

// 按 batch_id 查询每个文件的状态
for (let i = 0; i < 100; i++) {
  const { data: result } = await axios.get(
    `https://mineru.net/api/v4/extract-results/batch/${batchId}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  const items = result.data.extract_result ?? [];
  console.log(items.map((item) => `${item.file_name}:${item.state}`).join(", ") || "waiting");

  if (items.length && items.every((item) => item.state === "done" || item.state === "failed")) {
    for (const item of items) console.log(item.full_zip_url || item.err_msg);
    break;
  }
  await new Promise((r) => setTimeout(r, 3000));
}
