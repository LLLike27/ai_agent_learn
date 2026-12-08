import axios from "axios";

// 官方示例 PDF，可换成自己的文件地址
const fileUrl = "https://cdn-mineru.openxlab.org.cn/demo/example.pdf";

// 提交 URL 解析，免 Token。限制：≤10MB、≤20 页
const { data: created } = await axios.post("https://mineru.net/api/v1/agent/parse/url", {
  url: fileUrl,
  language: "ch",
  page_range: "1-10",
  enable_table: true,
  is_ocr: false,
  enable_formula: true,
});
if (created.code !== 0) throw new Error(created.msg);

const taskId = created.data.task_id;
console.log("task_id:", taskId);

// 轮询：uploading / pending / running / done / failed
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
