// TraceCpp: parse a bounded integer subset into closures, then record immutable frames.
function trace(source, input = "") {
  const frames = [],
    scopes = [new Map()];
  let line = 1,
    output = "",
    reads = 0,
    operations = 0;
  const fail = (message) => {
    throw new Error(message);
  };
  const checked = (n) => {
    if (!Number.isInteger(n) || n < -2147483648 || n > 2147483647)
      fail("超出 32 位 int 范围");
    return n || 0;
  };
  function record(note, error = false) {
    const vars = new Map();
    for (const scope of scopes)
      for (const [name, value] of scope)
        vars.set(name, Array.isArray(value) ? [...value] : value);
    frames.push({
      line,
      note,
      error,
      vars: Object.fromEntries(vars),
      output,
      reads,
    });
  }
  function step(at) {
    line = at;
    if (++operations > 1000) fail("已达到 1000 步上限，请检查循环退出条件");
  }
  const priority = new Map([
    ["||", 1],
    ["&&", 2],
    ["==", 3],
    ["!=", 3],
    ["<", 4],
    [">", 4],
    ["<=", 4],
    [">=", 4],
    ["+", 5],
    ["-", 5],
    ["*", 6],
    ["/", 6],
    ["%", 6],
  ]);
  function binary(op, a, b) {
    if ((op === "/" || op === "%") && !b)
      fail("除数不能为 0，请检查 / 或 % 右侧的值");
    if ((op === "/" || op === "%") && a === -2147483648 && b === -1)
      fail("商超出 32 位 int 范围");
    switch (op) {
      case "+":
        return checked(a + b);
      case "-":
        return checked(a - b);
      case "*":
        return checked(a * b);
      case "/":
        return checked(Math.trunc(a / b));
      case "%":
        return checked(a % b);
      case "<":
        return +(a < b);
      case ">":
        return +(a > b);
      case "<=":
        return +(a <= b);
      case ">=":
        return +(a >= b);
      case "==":
        return +(a === b);
      case "!=":
        return +(a !== b);
      case "&&":
      case "||":
        return +!!b;
      default:
        fail("不支持运算符 " + op);
    }
  }
  try {
    if (source.length > 6000 || input.length > 4096) fail("代码或输入过长");
    const data = input.trim() ? input.trim().split(/\s+/) : [];
    const tokens = [];
    source.split("\n").forEach((s, i) => {
      line = i + 1;
      if (/^\s*#\s*include\s*<iostream>\s*$/.test(s)) return;
      const re =
        /\s+|\/\/.*|"(?:[^"\\]|\\[nt"\\])*"|std::(?:cout|endl|cin)\b|[a-zA-Z_]\w*|\d+|\+\+|--|<<|>>|&&|\|\||[+*/%!=<>-]=|[(){};=+*/%!,<>\[\]-]|./g;
      for (const [t] of s.matchAll(re))
        if (t.trim() && !t.startsWith("//"))
          tokens.push([t.replace(/^std::/, ""), line]);
    });
    if (tokens.length > 1200) fail("最多允许 1200 个词法单元");
    tokens.push(["", line]);
    let p = 0;
    const peek = () => tokens[p][0],
      at = () => tokens[p][1];
    function take(expected) {
      line = at();
      if (!peek() || (expected && peek() !== expected))
        fail(
          "需要 " + (expected || "表达式") + "，遇到 " + (peek() || "文件结尾"),
        );
      return tokens[p++][0];
    }
    const eat = (t) => peek() === t && take();
    function identifier() {
      const name = take();
      if (
        !/^[a-zA-Z_]\w*$/.test(name) ||
        /^(int|if|for|while|else|return|cout|cin|endl|true|false|break|continue)$/.test(
          name,
        )
      )
        fail("需要变量名，遇到 " + name);
      return name;
    }
    function target() {
      const name = identifier(),
        index = eat("[") ? expression() : null;
      if (index) take("]");
      return () => {
        const scope = scopes.findLast((s) => s.has(name));
        if (!scope) fail("找不到变量 " + name + "，请检查声明和作用域");
        const value = scope.get(name);
        if (Array.isArray(value) !== !!index) fail(name + " 的下标用法不正确");
        const i = index?.();
        if (index && (i < 0 || i >= value.length))
          fail(
            name + "[" + i + "] 越界，有效下标为 0 到 " + (value.length - 1),
          );
        return {
          label: index ? name + "[" + i + "]" : name,
          get() {
            const n = index ? value[i] : value;
            if (n === null) fail(name + " 尚未初始化");
            return n;
          },
          set(n) {
            if (index) value[i] = n;
            else scope.set(name, n);
          },
        };
      };
    }
    function expression(min = 1) {
      let left;
      if (eat("(")) {
        left = expression();
        take(")");
      } else if (["-", "+", "!"].includes(peek())) {
        const op = take(),
          x = expression(7);
        left = () => (op === "!" ? +!x() : checked(op === "-" ? -x() : x()));
      } else if (/^\d+$/.test(peek()) || ["true", "false"].includes(peek())) {
        const t = take();
        if (/^0\d/.test(t)) fail("仅支持十进制整数，请去掉前导零");
        const n = checked(t === "true" ? 1 : t === "false" ? 0 : Number(t));
        left = () => n;
      } else {
        const ref = target();
        left = () => ref().get();
      }
      while (priority.get(peek()) >= min) {
        const op = take(),
          a = left,
          b = expression(priority.get(op) + 1);
        left = () => {
          const x = a();
          if (op === "&&" && !x) return 0;
          if (op === "||" && x) return 1;
          return binary(op, x, b());
        };
      }
      return left;
    }
    function simple() {
      const row = at();
      let run;
      if (eat("int")) {
        const name = identifier(),
          array = !!eat("[");
        let size = 0,
          init = [],
          assigned = false;
        if (array) {
          if (peek() !== "]") {
            const t = take();
            if (!/^[1-9]\d*$/.test(t)) fail("数组长度应为正整数常量");
            size = Number(t);
          }
          take("]");
        }
        if (eat("=")) {
          assigned = true;
          if (array) {
            take("{");
            while (peek() !== "}") {
              init.push(expression());
              if (!eat(",")) break;
            }
            take("}");
            if (!size) size = init.length;
          } else init.push(expression());
        }
        if (array && (size < 1 || size > 64 || init.length > size))
          fail("数组长度应为 1 至 64，且不能少于初始元素数");
        run = () => {
          const local = scopes.at(-1);
          if (local.has(name)) fail(name + " 在当前作用域重复声明");
          if (scopes.reduce((n, s) => n + s.size, 0) >= 40)
            fail("同时存在的变量过多");
          local.set(name, null);
          const values = init.map((f) => f());
          local.set(
            name,
            array
              ? Array.from(
                  { length: size },
                  (_, i) => values[i] ?? (assigned ? 0 : null),
                )
              : (values[0] ?? null),
          );
          record("声明 " + name);
        };
      } else if (["cin", "cout"].includes(peek())) {
        const read = take() === "cin",
          arrow = read ? ">>" : "<<",
          items = [];
        do {
          take(arrow);
          if (read) items.push(target());
          else if (eat("endl")) items.push(() => "\n");
          else if (peek().startsWith('"')) {
            const s = JSON.parse(take());
            items.push(() => s);
          } else items.push(expression(5));
        } while (peek() === arrow);
        run = () => {
          for (const item of items) {
            if (read) {
              const ref = item(),
                t = data[reads];
              if (t === undefined || !/^[-+]?\d+$/.test(t))
                fail("请在输入框提供第 " + (reads + 1) + " 个整数");
              ref.set(checked(Number(t)));
              reads++;
            } else output += item();
            if (output.length > 8192) fail("输出超过 8192 个字符");
          }
          record(read ? "读取输入" : "写入输出");
        };
      } else {
        const prefix = eat("++") || eat("--"),
          ref = target(),
          op = prefix || take();
        if (!["++", "--", "=", "+=", "-=", "*=", "/=", "%="].includes(op))
          fail("暂不支持 " + op + "，请检查赋值语句");
        const rhs = ["++", "--"].includes(op) ? () => 1 : expression();
        run = () => {
          const r = ref(),
            n = op === "=" ? rhs() : binary(op[0], r.get(), rhs());
          r.set(n);
          record(r.label + " ← " + n);
        };
      }
      return () => {
        step(row);
        run();
      };
    }
    function scoped(fn) {
      scopes.push(new Map());
      const signal = fn();
      scopes.pop();
      return signal;
    }
    function block(depth) {
      const list = [];
      while (peek() && peek() !== "}") list.push(statement(depth));
      return () => {
        for (const f of list) {
          const sig = f();
          if (sig) return sig;
        }
      };
    }
    function statement(depth) {
      const row = at();
      if (eat("{")) {
        const body = block(depth);
        take("}");
        return () => scoped(body);
      }
      if (eat(";"))
        return () => {
          step(row);
          record("空语句");
        };
      if (["return", "break", "continue"].includes(peek())) {
        const sig = take();
        if (sig === "return") take("0");
        else if (!depth) fail(sig + " 必须位于循环内");
        take(";");
        return () => {
          step(row);
          record(sig);
          return sig;
        };
      }
      if (["if", "while", "for"].includes(peek())) {
        const kind = take();
        take("(");
        let init, inc;
        if (kind === "for") {
          if (peek() !== ";") init = simple();
          take(";");
        }
        const conditionLine = at();
        const test = kind === "for" && peek() === ";" ? () => 1 : expression();
        if (kind === "for") {
          take(";");
          if (peek() !== ")") inc = simple();
        }
        take(")");
        const body = statement(kind === "if" ? depth : depth + 1);
        const alt = kind === "if" && eat("else") ? statement(depth) : null;
        function check() {
          step(conditionLine);
          const yes = !!test();
          record(kind + " 条件为" + (yes ? "真" : "假"));
          return yes;
        }
        if (kind === "if")
          return () => (check() ? scoped(body) : alt ? scoped(alt) : undefined);
        return () =>
          scoped(() => {
            init?.();
            while (check()) {
              const sig = scoped(body);
              if (sig === "break") break;
              if (sig === "return") return sig;
              inc?.();
            }
          });
      }
      const f = simple();
      take(";");
      return f;
    }
    if (eat("using")) {
      take("namespace");
      take("std");
      take(";");
    }
    const main = peek() === "int" && tokens[p + 1]?.[0] === "main";
    if (main) {
      take("int");
      take("main");
      take("(");
      take(")");
      take("{");
    }
    const program = block(0);
    if (main) take("}");
    if (peek()) {
      line = at();
      fail("多余的符号 " + peek());
    }
    program();
    if (!frames.length) fail("请输入 int 声明、循环或 cout 语句");
    else record("执行结束");
  } catch (e) {
    record(e instanceof RangeError ? "代码嵌套过深" : e.message, true);
  }
  return frames;
}
if (typeof module !== "undefined") module.exports = trace;
