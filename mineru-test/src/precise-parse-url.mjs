import axios from "axios";

// https://mineru.net/apiManage/token 页面创建
const token = "API管理页面自定创建的token";
const fileUrl = "https://cdn-mineru.openxlab.org.cn/demo/example.pdf";

// 创建单个文件解析任务。只接受 URL，不支持直接上传
const { data: created } = await axios.post(
  "https://mineru.net/api/v4/extract/task",
  {
    url: fileUrl,
    model_version: "vlm", // pipeline | vlm | MinerU-HTML（html 文件必须用 MinerU-HTML）
    is_ocr: false,
    enable_formula: true,
    enable_table: true,
    language: "ch",
  },
  { headers: { Authorization: `Bearer ${token}` } },
);
if (created.code !== 0) throw new Error(created.msg);

const taskId = created.data.task_id;
console.log("task_id:", taskId);

// 轮询：pending / running / converting / done / failed
for (let i = 0; i < 100; i++) {
  const { data: result } = await axios.get(`https://mineru.net/api/v4/extract/task/${taskId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const task = result.data;
  console.log(task.state, task.extract_progress ?? "");

  if (task.state === "done") {
    // zip 内含 full.md、json，可用 extra_formats 额外导出 docx / html / latex
    console.log(task.full_zip_url);
    break;
  }
  if (task.state === "failed") throw new Error(task.err_msg);
  await new Promise((r) => setTimeout(r, 3000));
}
