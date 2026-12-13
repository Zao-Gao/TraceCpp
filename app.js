const samples = [
  [
    "数组求和",
    `int a[] = {3, 1, 4, 2};
int sum = 0;
for (int i = 0; i < 4; i++) {
  sum += a[i];
}
cout << sum;`,
    "",
  ],
  [
    "冒泡排序",
    `int a[] = {7, 2, 5, 1};
for (int i=0; i<3; i++) {
  for (int j=0; j<3-i; j++) {
    if (a[j] > a[j+1]) {
      int t = a[j];
      a[j] = a[j+1];
      a[j+1] = t;
    }
  }
}
for (int k=0; k<4; k++)
  cout << a[k] << " ";`,
    "",
  ],
  [
    "最大公约数",
    `int a;
int b;
cin >> a >> b;
while (b != 0) {
  int r = a % b;
  a = b;
  b = r;
}
cout << a;`,
    "48 18",
  ],
  [
    "排错 · 下标越界",
    `int a[] = {4, 6, 8};
for (int i=0; i<=3; i++) {
  cout << a[i] << " ";
}`,
    "",
  ],
  [
    "排错 · 未初始化",
    `int total;
for (int i=1; i<=3; ++i) {
  total += i;
}
cout << total;`,
    "",
  ],
];
const $ = (id) => document.getElementById(id);
let frames = [],
  pos = 0,
  timer = null;
function element(tag, text, style = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = style;
  return el;
}
function stop() {
  clearInterval(timer);
  timer = null;
  $("play").textContent = "播放";
}
function show(n) {
  pos = Math.min(frames.length - 1, Math.max(n, 0));
  const f = frames[pos],
    old = frames[pos - 1]?.vars;
  $("count").textContent = pos + 1 + " / " + frames.length;
  $("slider").value = pos;
  $("note").textContent = "第 " + f.line + " 行 · " + f.note;
  $("note").className = f.error ? "error" : "";
  $("out").textContent = f.output || "暂无输出";
  $("out").scrollTop = $("out").scrollHeight;
  $("reads").textContent = "已读入 " + f.reads + " 个整数";
  const lines = $("lines");
  lines.querySelector(".active")?.classList.remove("active");
  const current = lines.children[f.line - 1];
  if (current) {
    current.className = "active";
    lines.scrollTop =
      current.offsetTop -
      lines.firstChild.offsetTop -
      lines.clientHeight / 2 +
      14;
  }
  $("vars").replaceChildren();
  for (const [key, v] of Object.entries(f.vars)) {
    const row = element("div", "", "var");
    row.append(element("strong", key));
    const arr = Array.isArray(v);
    (arr ? v : [v]).forEach((val, i) => {
      const before = arr ? old?.[key]?.[i] : old?.[key];
      const cell = element(
        "span",
        val ?? "?",
        before === val ? "cell" : "cell changed",
      );
      if (arr) cell.prepend(element("small", "[" + i + "]"));
      row.append(cell);
    });
    $("vars").append(row);
  }
  if (!$("vars").childNodes.length)
    $("vars").append(element("small", "暂无变量"));
  $("prev").disabled = pos === 0;
  $("next").disabled = $("end").disabled = pos === frames.length - 1;
  if ($("next").disabled) {
    stop();
    $("play").textContent = "重播";
  } else if (!timer) $("play").textContent = "播放";
}
function run() {
  stop();
  $("src").hidden = true;
  $("lines").hidden = false;
  $("run").textContent = "编辑代码";
  const code = $("src").value;
  frames = trace(code, $("stdin").value);
  $("lines").replaceChildren(
    ...code
      .slice(0, 6000)
      .split("\n")
      .map((s, i) => {
        const line = element("div", s);
        line.prepend(element("i", i + 1));
        return line;
      }),
  );
  $("slider").max = frames.length - 1;
  for (const el of document.querySelectorAll("nav button,#slider,#export"))
    el.disabled = false;
  show(frames.at(-1).error ? frames.length - 1 : 0);
}
function edit() {
  stop();
  $("src").hidden = false;
  $("lines").hidden = true;
  $("run").textContent = "▶ 运行并回放";
  $("note").className = "";
  $("note").textContent = "编辑完成后，点击运行并回放。";
  for (const id of ["vars", "count", "out", "reads"]) $(id).replaceChildren();
  for (const el of document.querySelectorAll("nav button,#slider,#export"))
    el.disabled = true;
}
$("stdin").oninput = edit;
$("run").onclick = () => {
  if ($("src").hidden) {
    edit();
    $("src").focus();
  } else run();
};
$("slider").oninput = (e) => {
  stop();
  show(+e.target.value);
};
$("next").onclick = () => {
  stop();
  show(pos + 1);
};
$("prev").onclick = () => {
  stop();
  show(pos - 1);
};
$("end").onclick = () => {
  stop();
  show(frames.length - 1);
};
$("play").onclick = () => {
  if (timer) return stop();
  if (pos === frames.length - 1) show(0);
  if (frames.length === 1) return;
  $("play").textContent = "暂停";
  timer = setInterval(() => show(pos + 1), 650);
};
$("export").onclick = () => {
  const payload = JSON.stringify(
    { source: $("src").value, input: $("stdin").value, frames },
    null,
    2,
  );
  const link = element("a", "");
  link.href = URL.createObjectURL(
    new Blob([payload], { type: "application/json" }),
  );
  link.download = "trace.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
samples.forEach(([name], i) => $("example").add(new Option(name, i)));
$("example").onchange = () => {
  const [, code, input] = samples[$("example").selectedIndex];
  $("src").value = code;
  $("stdin").value = input;
  run();
};
$("example").onchange();
