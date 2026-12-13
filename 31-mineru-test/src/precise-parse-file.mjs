import axios from "axios";
import fs from "node:fs";

// https://mineru.net/apiManage/token 页面创建
const token = "sk-BNswj6TP4fN9gpAMWCyOi8U9gU7f4OY6pMrVGK6qCbMpdAbJ";
const filePath = "./example.pdf";

// 申请上传链接。单次最多 50 个，链接 24 小时内有效
const { data: created } = await axios.post(
  "https://mineru.net/api/v4/file-urls/batch",
  {
    files: [{ name: "example.pdf", data_id: "demo" }],
    model_version: "vlm",
    enable_formula: true,
    enable_table: true,
    language: "ch",
  },
  { headers: { Authorization: `Bearer ${token}` } },
);
if (created.code !== 0) throw new Error(created.msg);

const { batch_id: batchId, file_urls: uploadUrls } = created.data;
console.log("batch_id:", batchId);

// 上传完成后不用再提交任务，服务端会自动开始解析。不要设置 Content-Type
await axios.put(uploadUrls[0], fs.readFileSync(filePath), {
  headers: { "Content-Type": false },
  maxBodyLength: Infinity,
});
console.log("uploaded");

// 按 batch_id 查询。waiting-file 表示还在等上传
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
