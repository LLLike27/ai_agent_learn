import axios from "axios";
import fs from "node:fs";

// 本地文件，单文件 ≤10MB、≤20 页
// const filePath = "./example.pdf";
const filePath = "./scanned-1page.pdf";

// 申请签名上传地址，上传完成后会自动开始解析

const { data: created } = await axios.post("https://mineru.net/api/v1/agent/parse/file", {
  file_name: "example.pdf",
  language: "ch",
  page_range: "1-10",
  enable_table: true,
  is_ocr: true,
  enable_formula: true,
});
if (created.code !== 0) throw new Error(created.msg);

const { task_id: taskId, file_url: uploadUrl } = created.data;
console.log("task_id:", taskId);

// PUT 上传文件。不要设置 Content-Type
await axios.put(uploadUrl, fs.readFileSync(filePath), {
  headers: { "Content-Type": false },
  maxBodyLength: Infinity,
});
console.log("uploaded");

// 轮询：waiting-file / pending / running / done / failed
for (let i = 0; i < 100; i++) {
  const { data: result } = await axios.get(`https://mineru.net/api/v1/agent/parse/${taskId}`);
  const task = result.data;
  console.log(task.state);

  if (task.state === "done") {
    console.log(task.markdown_url);
    break;
  }
  if (task.state === "failed") throw new Error(task.err_msg);
  await new Promise((r) => setTimeout(r, 3000));
}
