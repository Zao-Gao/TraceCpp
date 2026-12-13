"""Check every answer with a local C++17 compiler. Run only on trusted snippets."""
import json
from pathlib import Path
import subprocess
import tempfile

page = Path(__file__).with_name("practice.html").read_text(encoding="utf-8")
bank = json.loads(page.split('<script id="questions" type="application/json">')[1].split('</script>')[0])
assert bank and len({q[1] for q in bank}) == len(bank)
program = ["#include <iostream>", "using namespace std;", "int main() {"]
for group, snippet, key, wrong, reason in bank:
    assert group and reason and len(wrong) == 3 and len(set([key, *wrong])) == 4
    program.extend(["{", snippet, r"cout << '\n';", "}"])
program.append("}")
with tempfile.TemporaryDirectory() as tmp:
    exe = Path(tmp) / "check"
    subprocess.run(["g++", "-std=c++17", "-pedantic-errors", "-x", "c++", "-", "-o", str(exe)],
                   input="\n".join(program), text=True, check=True)
    results = subprocess.check_output([str(exe)], text=True, timeout=5).splitlines()
assert len(results) == len(bank)
for number, (result, entry) in enumerate(zip(results, bank), 1):
    assert result == entry[2], (number, result, entry[2])
print(f"{len(bank)} answers verified with g++ (C++17)")
