#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 web/js/data-bundle.js —— 把 web/data/**/*.json 内联进 window.__DATA__。

用途：纯前端站点以 file:// 双击打开时，fetch 会被浏览器拦截，
此时 Data.get 回退到内联的 window.__DATA__（详见 web/js/data.js）。
每次新增 / 修改 data 下的 json 后，重新运行本脚本即可刷新离线兜底数据。

用法（在仓库内任意位置均可，脚本自定位 web 根目录）：
    python3 web/tools/gen_data_bundle.py

输出：
    web/js/data-bundle.js
    // 自动生成：内联 data/**/*.json，供 file:// 直接打开时回退使用
    window.__DATA__ = {"data/xxx.json": {...}, ...};
    console.log('[data-bundle] loaded', N);

键名规则（与 web/js/data.js 的 get() 对齐）：
    - 相对 web 根目录，保留 "data/" 前缀
    - 统一使用正斜杠 "/"，去掉前导 "./"
    例：web/data/exercises/p1.json -> "data/exercises/p1.json"
        web/data/p3a/u1.json      -> "data/p3a/u1.json"
"""

import glob
import json
import os
import sys

# 脚本位于 web/tools/gen_data_bundle.py -> web 根目录为 tools 的上一级
HERE = os.path.dirname(os.path.abspath(__file__))
WEB_ROOT = os.path.dirname(HERE)
DATA_DIR = os.path.join(WEB_ROOT, "data")
OUT_FILE = os.path.join(WEB_ROOT, "js", "data-bundle.js")


def main():
    if not os.path.isdir(DATA_DIR):
        print("[data-bundle] 未找到 data 目录：%s" % DATA_DIR, file=sys.stderr)
        sys.exit(1)

    pattern = os.path.join(DATA_DIR, "**", "*.json")
    files = sorted(glob.glob(pattern, recursive=True))

    bundle = {}
    skipped = 0
    for f in files:
        rel = os.path.relpath(f, WEB_ROOT)          # e.g. data/exercises/p1.json
        key = rel.replace(os.sep, "/")               # 统一为正斜杠
        if key.startswith("./"):
            key = key[2:]
        try:
            with open(f, "r", encoding="utf-8") as fh:
                bundle[key] = json.load(fh)
        except (ValueError, OSError) as exc:
            skipped += 1
            print("[data-bundle] 跳过（解析失败）：%s -> %s" % (key, exc), file=sys.stderr)

    # 紧凑输出，保持与既有产物一致（ensure_ascii=False 保留中文）
    payload = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))
    lines = [
        "// 自动生成：内联 data/**/*.json，供 file:// 直接打开时回退使用",
        "window.__DATA__ = " + payload + ";",
        "console.log('[data-bundle] loaded', Object.keys(window.__DATA__).length);",
        "",
    ]
    with open(OUT_FILE, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines))

    print("[data-bundle] 已写入 %s（%d 个文件内联，跳过 %d 个）" %
          (os.path.relpath(OUT_FILE, WEB_ROOT), len(bundle), skipped))


if __name__ == "__main__":
    main()
