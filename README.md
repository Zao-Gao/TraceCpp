# TraceCpp · 逐步看懂 C++

A browser-based execution visualizer for a **small integer subset of C++17**. Step back through loops, inspect arrays and export a reproducible trace. Chinese UI. No build, accounts, server calls or native execution in the browser.

[中文使用说明](#使用方法) · [Supported syntax](#scope) · [Tests](#verification)

<img src="preview.png" width="320" alt="Array sum trace with current line, variables and playback controls">

## 使用方法

解压项目，用现代浏览器打开 index.html，保留同目录的 engine.js 和 app.js。也可以在本目录运行 `python3 -m http.server 8000 --bind 127.0.0.1` 并访问 http://127.0.0.1:8000/ 。

1. 选择「排错 · 下标越界」。程序停在第 3 行，i 为 3，但最后一个合法下标为 2。
2. 点击「上一步」，查看循环为什么还在继续。点击「编辑代码」，将 i<=3 改为 i<3。
3. 点击「运行并回放」和「到结尾」，检查输出是否为 4 6 8。也可以拖动进度条逐步回看。
4. 尝试「最大公约数」，输入 84 30，再运行。结果应为 6。

导出的 JSON 包含源码、输入、每一步的变量、输出和行号。分享前请移除个人信息。切换示例或刷新页面会丢弃编辑。输出练习是独立的 18 道选择题，其中有些语法超出回放器的支持范围。

## Scope

Paste statements or an int main() wrapper. Supported constructs include decimal signed 32-bit int arithmetic, comparisons, short-circuit logic, one-dimensional arrays, if/else, for, while, break, continue, return 0, cin and cout. Use one name per declaration, standalone increments and parenthesized comparisons for stream output. Use double quotes for text output.

This is an educational interpreter, not a complete compiler or a validator. It models executed paths only. No user functions, pointers, floating point, STL, macros, general strings or character literals. It assumes standard stream names and accepts snippets without headers. A failed input read stops the simulation. Undefined operations such as uninitialized reads are reported instead of assigning arbitrary values. Confirm unfamiliar constructs with a real compiler.

Limits per run: 6,000 source characters, 1,200 tokens, 1,000 execution steps, 40 live declarations, 64 elements per array and 8,192 output characters.

## Architecture

- engine.js tokenizes source with line numbers. A precedence parser builds expression and statement closures that operate on a stack of lexical scopes. Every mutation or control decision captures a snapshot, copying arrays to preserve previous values.
- app.js renders snapshots and exports JSON. User code is never passed to eval or a compiler.
- practice.html runs independently of the interpreter.

## Verification

With Node.js 20+, Python 3.9+ and g++ on Linux, run:

~~~sh
node test.js
python3 verify.py
~~~

The first command compares 109 cases to g++ and tests diagnostics, input and snapshot isolation. The second checks all 18 quiz answers. Both commands compile and execute local fixtures, so review changes to those fixtures before testing.

## Contributing

For a bug, include a minimal snippet, input, expected output, actual result and browser version. For language additions, include a compiler comparison and an error case in test.js. Keep the runtime dependency-free.

MIT licensed. See [LICENSE](LICENSE).
