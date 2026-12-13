// Run with Node 20+ and g++. Only these trusted fixtures go to the compiler.
const trace = require("./engine");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const cases = [
  "int x=1; {int x=2;cout<<x;} cout<<x;",
  "int a[4]={3,7};a[2]=a[0]+a[1]; cout<<a[2]<<a[3];",
  "int i=0;while(i<9){++i;if(i==3)continue;if(i==6)break;cout<<i;}",
  "int a=48;int b=18;while(b){int r=a%b;a=b;b=r;}cout<<a;",
  "int s=0;for(int i=0;i<5;i++){for(int j=0;j<i;j++)s+=j;}cout<<s;",
  "int x=0;if(x && 10/x)cout<<1;else cout<<2;",
  "int x=3;cout<<(x>2 && x!=4)<<(!x);",
  "int x=3;if(x>0) if(x>4)cout<<0;else cout<<1;",
  "int a[]={7,2,5,1};for(int i=0;i<3;i++){for(int j=0;j<3-i;j++){if(a[j]>a[j+1]){int t=a[j];a[j]=a[j+1];a[j+1]=t;}}}for(int k=0;k<4;k++)cout<<a[k];",
];
for (let x = -12; x <= 12; x++)
  for (const y of [-5, -2, 2, 5])
    cases.push(
      "int x=" + x + ";int y=" + y + ';cout<<x/y<<","<<x%y<<","<<x+y*2;',
    );
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tracecpp-"));
try {
  const exe = path.join(dir, "reference");
  const program =
    "#include <iostream>\nusing namespace std;int main(){" +
    cases.map((s) => "{" + s + "cout<<endl;}").join("\n") +
    "}";
  execFileSync(
    "g++",
    ["-std=c++17", "-pedantic-errors", "-x", "c++", "-", "-o", exe],
    { input: program },
  );
  const expected = execFileSync(exe, { encoding: "utf8", timeout: 5000 })
    .trimEnd()
    .split(/\r?\n/);
  cases.forEach((s, i) => {
    const last = trace(s).at(-1);
    assert.equal(last.error, false, s + last.note);
    assert.equal(last.output, expected[i], s);
  });
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
const errors = [
  ["int a[2]={};\ncout<<a[2];", "越界", 2],
  ["int a[2]={};cout<<a[-1];", "越界", 1],
  ["int n;cin>>n;", "输入框", 1],
  ["int x;cout<<x;", "初始化", 1],
  ["cout<<3/0;", "除数", 1],
  ["int x=2147483647;x++;", "32 位", 1],
  ["while(1){}", "1000", 1],
  ["int a=0;\ncout<<b;", "找不到", 2],
  ["int x=3", "需要", 1],
  ["break;", "循环", 1],
];
for (const [src, reason, line] of errors) {
  const f = trace(src).at(-1);
  assert(f.error && f.note.includes(reason), src + f.note);
  assert.equal(f.line, line);
}
assert.equal(
  trace(
    "#include <iostream>\nint main(){int x;std::cin>>x;std::cout<<x*2;return 0;}",
    "21",
  ).at(-1).output,
  "42",
);
assert.deepEqual(trace("int a[]={1};a[0]++;")[0].vars.a, [1]);
console.log(
  cases.length +
    " compiler comparisons, " +
    errors.length +
    " diagnostics, input and snapshot checks passed",
);
