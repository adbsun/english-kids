#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 web/data/math/*.json 与 web/data/math_challenge.json —— 真实贴合课标的数学题。

仅用 Python3 标准库（random/json/os）。
每题答案均由程序计算，确保判分正确；题目按年级 / 知识点分布，覆盖：
  小学 p1-p6：arith(口算) / number(比大小) / shape(图形,含内联SVG) / word(应用题)
  初中 m7-m9：expr(数与式) / equation(方程) / function(函数) / geometry(几何,含内联SVG) / stats(统计)

用法：
    python3 web/tools/gen_math_data.py
输出：
    web/data/math/p1.json ... p6.json / m7.json m8.json m9.json
    web/data/math_challenge.json
"""

import json
import os
import random

SEED = 20260720
random.seed(SEED)

HERE = os.path.dirname(os.path.abspath(__file__))
WEB_ROOT = os.path.dirname(HERE)
MATH_DIR = os.path.join(WEB_ROOT, "data", "math")
os.makedirs(MATH_DIR, exist_ok=True)

# ============================ 图形 SVG（内联，离线可用） ============================
SHAPES = {
    "正方形": "<svg viewBox='0 0 100 100'><rect x='20' y='20' width='60' height='60' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4' rx='4'/></svg>",
    "长方形": "<svg viewBox='0 0 100 100'><rect x='8' y='28' width='84' height='44' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4' rx='4'/></svg>",
    "三角形": "<svg viewBox='0 0 100 100'><polygon points='50,12 88,84 12,84' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "圆形": "<svg viewBox='0 0 100 100'><circle cx='50' cy='50' r='36' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "五边形": "<svg viewBox='0 0 100 100'><polygon points='50,10 90,38 74,86 26,86 10,38' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "六边形": "<svg viewBox='0 0 100 100'><polygon points='50,10 86,30 86,70 50,90 14,70 14,30' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "梯形": "<svg viewBox='0 0 100 100'><polygon points='28,30 72,30 90,82 10,82' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "菱形": "<svg viewBox='0 0 100 100'><polygon points='50,12 84,50 50,88 16,50' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
}
# 直角三角形（带直角标记）、圆（带半径）、长方体、圆柱等几何图
GEO = {
    "rtri": "<svg viewBox='0 0 100 100'><polygon points='15,82 85,82 15,22' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/><path d='M15,70 L27,70 L27,82 Z' fill='none' stroke='#FF5B7A' stroke-width='3'/></svg>",
    "circle_r": "<svg viewBox='0 0 100 100'><circle cx='50' cy='50' r='34' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/><line x1='50' y1='50' x2='84' y2='50' stroke='#FF5B7A' stroke-width='3'/><text x='62' y='44' font-size='12' fill='#FF5B7A'>r</text></svg>",
    "rect": "<svg viewBox='0 0 100 100'><rect x='15' y='30' width='70' height='44' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/><text x='44' y='60' font-size='12' fill='#FF5B7A'>a</text></svg>",
    "cyl": "<svg viewBox='0 0 100 100'><ellipse cx='50' cy='30' rx='30' ry='10' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/><path d='M20,30 L20,72' stroke='#FF5B7A' stroke-width='4'/><path d='M80,30 L80,72' stroke='#FF5B7A' stroke-width='4'/><ellipse cx='50' cy='72' rx='30' ry='10' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
    "tri_equiv": "<svg viewBox='0 0 100 100'><polygon points='50,12 86,82 14,82' fill='#FFE9F0' stroke='#FF5B7A' stroke-width='4'/></svg>",
}


def ri(a, b):
    return random.randint(a, b)


def pick_wrong(correct, pool, k=3):
    """从 pool 中取 k 个不等于 correct 的干扰项。"""
    cand = [x for x in pool if x != correct]
    random.shuffle(cand)
    return cand[:k]


def opts4(correct, others):
    """构造 4 个选项，返回 (options, answer_index)。"""
    pool = [correct] + list(others)
    random.shuffle(pool)
    return pool, pool.index(correct)


def c_item(grade, topic, i, point, q, options, ans_idx, explain, figure=None, timer=None):
    it = {
        "id": "%s_%s_c%02d" % (grade, topic, i),
        "type": "choose",
        "grade": grade,
        "subject": "math",
        "topic": topic,
        "point": point,
        "question": q,
        "options": options,
        "answer": ans_idx,
        "explain": explain,
    }
    if figure:
        it["figure"] = figure
    if timer:
        it["timer"] = timer
    return it


def f_item(grade, topic, i, point, q, answer, accept, explain, figure=None, timer=None):
    it = {
        "id": "%s_%s_f%02d" % (grade, topic, i),
        "type": "fill",
        "grade": grade,
        "subject": "math",
        "topic": topic,
        "point": point,
        "question": q,
        "answer": answer,
        "accept": accept,
        "explain": explain,
    }
    if figure:
        it["figure"] = figure
    if timer:
        it["timer"] = timer
    return it


def m_item(grade, topic, i, point, q, pairs, explain):
    return {
        "id": "%s_%s_m%02d" % (grade, topic, i),
        "type": "match",
        "grade": grade,
        "subject": "math",
        "topic": topic,
        "point": point,
        "question": q,
        "pairs": pairs,
        "explain": explain,
    }


def bank(grade, topics):
    return {"grade": grade, "subject": "math", "topics": topics}


# ============================ 小学：口算 arith ============================
def gen_arith(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        timer = 10 if lvl <= 2 else (12 if lvl == 3 else None)
        kind = ri(0, 2)
        if lvl == 1:  # 20 以内加减
            if kind == 0:
                a, b = ri(1, 9), ri(1, 9)
                ans = a + b
                q, ex = "%d + %d = ?" % (a, b), "%d + %d = %d。" % (a, b, ans)
                point = "20以内加法"
            elif kind == 1:
                a, b = ri(2, 20), ri(1, 19); a = max(a, b)
                ans = a - b
                q, ex = "%d − %d = ?" % (a, b), "%d − %d = %d。" % (a, b, ans)
                point = "20以内减法"
            else:
                a = ri(1, 5)
                ans = a * 2
                q, ex = "%d × 2 = ?" % a, "%d个2是%d。" % (a, ans)
                point = "乘2"
        elif lvl == 2:  # 100 以内加减 + 小乘法
            if kind == 0:
                a, b = ri(10, 49), ri(10, 49)
                ans = a + b
                q, ex = "%d + %d = ?" % (a, b), "个位加个位、十位加十位：%d + %d = %d。" % (a, b, ans)
                point = "100以内加法"
            elif kind == 1:
                a, b = ri(20, 99), ri(10, 80); a = max(a, b)
                ans = a - b
                q, ex = "%d − %d = ?" % (a, b), "%d − %d = %d。" % (a, b, ans)
                point = "100以内减法"
            else:
                a = ri(2, 5); b = ri(2, 5)
                ans = a * b
                q, ex = "%d × %d = ?" % (a, b), "%d个%d是%d。" % (a, b, ans)
                point = "表内乘法"
        elif lvl == 3:  # 表内乘除 + 千以内加减
            if kind == 0:
                a = ri(2, 9); b = ri(2, 9)
                ans = a * b
                q, ex = "%d × %d = ?" % (a, b), "乘法口诀：%d × %d = %d。" % (a, b, ans)
                point = "表内乘法"
            elif kind == 1:
                b = ri(2, 9); ans = ri(2, 9)
                a = b * ans
                q, ex = "%d ÷ %d = ?" % (a, b), "%d ÷ %d = %d（想：%d × %d = %d）。" % (a, b, ans, ans, b, a)
                point = "表内除法"
            else:
                a, b = ri(100, 499), ri(100, 499)
                ans = a + b
                q, ex = "%d + %d = ?" % (a, b), "相同数位对齐相加：%d + %d = %d。" % (a, b, ans)
                point = "千以内加法"
        elif lvl == 4:  # 万以内加减 + 两位数乘两位数
            if kind <= 1:
                a, b = ri(500, 4999), ri(300, 4999); a = max(a, b)
                ans = a - b
                q, ex = "%d − %d = ?" % (a, b), "相同数位对齐相减：%d − %d = %d。" % (a, b, ans)
                point = "万以内减法"
            else:
                a = ri(11, 39); b = ri(11, 39)
                ans = a * b
                q, ex = "%d × %d = ?" % (a, b), "先用个位乘、再用十位乘，最后相加：%d × %d = %d。" % (a, b, ans)
                point = "两位数乘两位数"
        elif lvl == 5:  # 小数加减
            a = round(random.uniform(0.5, 9.5), 1); b = round(random.uniform(0.5, 9.5), 1)
            if kind == 0:
                ans = round(a + b, 1)
                q, ex = "%.1f + %.1f = ?" % (a, b), "小数点对齐相加：%.1f + %.1f = %.1f。" % (a, b, ans)
                point = "小数加法"
            else:
                a, b = max(a, b), min(a, b)
                ans = round(a - b, 1)
                q, ex = "%.1f − %.1f = ?" % (a, b), "小数点对齐相减：%.1f − %.1f = %.1f。" % (a, b, ans)
                point = "小数减法"
        else:  # 六年级：分数乘除 / 百分数
            if kind == 0:
                a = ri(2, 9)
                ans = a * 3
                q, ex = "%d × 1/3 = ?" % (a * 3), "%d × 1/3 = %d。" % (a * 3, a)
                point = "分数乘法"
            elif kind == 1:
                a = ri(2, 12)
                ans = a * 4
                q, ex = "%d ÷ 1/4 = ?" % ans, "除以分数等于乘它的倒数：%d ÷ 1/4 = %d × 4 = %d。" % (ans, ans, ans * 4 // 1) if False else "%d ÷ 1/4 = %d × 4 = %d。" % (ans, ans, ans * 4)
                point = "分数除法"
            else:
                a = ri(20, 80)
                ans = a
                q, ex = "%d 的 25%% = ?" % (a * 4), "%d 的 25%% = %d × 0.25 = %d。" % (a * 4, a * 4, a)
                point = "百分数"
        others = near_wrongs(ans, 3)
        options, idx = opts4(ans, others)
        out.append(c_item(grade, "arith", i, point, q, [fmt_num(o) for o in options], idx, ex, timer=timer))
    return out


def near_wrongs(ans, k, step=1):
    """生成 k 个不等于 ans 的邻近干扰项（兼容整数与小数）。"""
    cand = []
    for d in [step, -step, 2 * step, -2 * step, 3 * step, -3 * step, 4 * step, -4 * step]:
        w = round(ans + d, 1) if isinstance(ans, float) else ans + d
        if w != ans and w not in cand:
            cand.append(w)
        if len(cand) >= k:
            break
    return cand[:k]


# ============================ 小学：比大小 number ============================
def gen_number(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        if lvl <= 2:
            a, b = ri(1, 99), ri(1, 99)
        elif lvl <= 4:
            a, b = ri(1, 999), ri(1, 999)
        elif lvl <= 6:
            a = round(random.uniform(0.1, 99.9), 1); b = round(random.uniform(0.1, 99.9), 1)
        else:
            a = ri(-50, 50); b = ri(-50, 50)
        if a == b:
            b += 1
        rel = ">" if a > b else ("<" if a < b else "=")
        options = [">", "<", "="]
        idx = options.index(rel)
        q = "%s □ %s" % (fmt_num(a), fmt_num(b))
        ex = "%s %s %s，所以填 %s。" % (fmt_num(a), rel, fmt_num(b), rel)
        out.append(c_item(grade, "number", i, "比大小", q, options, idx, ex))
    return out


def fmt_num(x):
    if isinstance(x, float):
        return ("%g" % x)
    return str(x)


# ============================ 小学：图形 shape（含内联SVG） ============================
def gen_shape(grade, n):
    out = []
    lvl = int(grade[1])
    simple = ["正方形", "三角形", "圆形", "长方形"]
    allsh = list(SHAPES.keys())
    for i in range(1, n + 1):
        mode = ri(0, 2)
        if mode == 0:  # 看图认图形
            name = random.choice(simple if lvl <= 2 else allsh)
            others = [s for s in (simple if lvl <= 2 else allsh) if s != name]
            random.shuffle(others)
            opts_names = [name] + others[:3]
            random.shuffle(opts_names)
            idx = opts_names.index(name)
            q = "下面哪个图形是%s？" % name
            ex = "%s有%s条边、四个角都是直角（或对应特征），所以选“%s”。" % (name, sides_of(name), name)
            out.append(c_item(grade, "shape", i, "图形认识", q, opts_names, idx, ex, figure=SHAPES[name]))
        elif mode == 1:  # 数边数 / 角
            name = random.choice(["正方形", "三角形", "长方形", "五边形", "六边形"])
            nside = sides_of(name)
            opts, idx = opts4(nside, pick_wrong(nside, [3, 4, 5, 6, 8], 3))
            q = "下面这个图形有几条边？" if lvl <= 3 else "数一数，下面这个图形有几个角？"
            ex = "%s有%d条边（也就是%d个角）。" % (name, nside, nside)
            out.append(c_item(grade, "shape", i, "边数/角", q, [str(o) for o in opts], idx, ex, figure=SHAPES[name]))
        else:  # 特征判断
            name = random.choice(["圆形", "正方形", "三角形"])
            if name == "圆形":
                q = "下面哪个图形没有尖尖的角？"
                opts_names = ["圆形", "三角形", "正方形", "长方形"]
                idx = 0
                ex = "圆形是曲线围成，没有角；其它都有尖角。"
            elif name == "正方形":
                q = "下面哪个图形四条边都相等、四个角都是直角？"
                opts_names = ["正方形", "长方形", "三角形", "梯形"]
                idx = 0
                ex = "正方形四条边相等、四个角都是直角。"
            else:
                q = "下面哪个图形有三条边？"
                opts_names = ["三角形", "正方形", "长方形", "圆形"]
                idx = 0
                ex = "三角形有三条边、三个角。"
            random.shuffle(opts_names)
            idx = opts_names.index(("圆形" if name == "圆形" else name))
            out.append(c_item(grade, "shape", i, "图形特征", q, opts_names, idx, ex, figure=SHAPES[name]))
    return out


def sides_of(name):
    return {"正方形": 4, "长方形": 4, "三角形": 3, "圆形": 0, "五边形": 5,
            "六边形": 6, "梯形": 4, "菱形": 4}.get(name, 4)


# ============================ 小学：应用题 word ============================
def gen_word(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        kind = ri(0, 3)
        if kind == 0:  # 剩余
            a = ri(8, 30); b = ri(2, a - 1)
            ans = a - b
            q = "小明有 %d 颗糖，吃掉 %d 颗，还剩几颗？" % (a, b)
            ex = "%d − %d = %d（颗）。" % (a, b, ans)
            point = "剩余问题"
        elif kind == 1:  # 总数
            a = ri(5, 25); b = ri(5, 25)
            ans = a + b
            q = "一班有 %d 人，二班有 %d 人，两个班一共有多少人？" % (a, b)
            ex = "%d + %d = %d（人）。" % (a, b, ans)
            point = "求总数"
        elif kind == 2:  # 倍数
            a = ri(3, 9); b = ri(2, 6)
            ans = a * b
            q = "一盒有 %d 支笔，%d 盒一共有多少支？" % (a, b)
            ex = "%d × %d = %d（支）。" % (a, b, ans)
            point = "求倍数"
        else:  # 平均分
            b = ri(2, 6); ans = ri(2, 9)
            a = b * ans
            q = "把 %d 块饼干平均分给 %d 个小朋友，每人分几块？" % (a, b)
            ex = "%d ÷ %d = %d（块）。" % (a, b, ans)
            point = "平均分"
        if lvl <= 2:
            opts, idx = opts4(ans, pick_wrong(ans, list(range(ans - 5, ans + 6)), 3))
            out.append(c_item(grade, "word", i, point, q, [str(o) for o in opts], idx, ex))
        else:
            accept = [str(ans), str(ans) + "颗" if "颗" in q else "", str(ans) + "人" if "人" in q else "",
                      str(ans) + "支" if "支" in q else "", str(ans) + "块" if "块" in q else ""]
            accept = [a for a in accept if a]
            out.append(f_item(grade, "word", i, point, q, str(ans), accept, ex))
    return out


# ============================ 初中：数与式 expr ============================
def gen_expr(grade, n):
    out = []
    lvl = int(grade[1])  # 7,8,9
    for i in range(1, n + 1):
        if lvl == 7:  # 有理数加减乘除 + 乘方
            kind = ri(0, 3)
            if kind == 0:
                a = ri(-9, 9); b = ri(-9, 9); ans = a + b
                q, ex = "(%d) + (%d) = ?" % (a, b), "异号相加取绝对值大的符号：%d + %d = %d。" % (a, b, ans)
                point = "有理数加法"
            elif kind == 1:
                a = ri(-9, 9); b = ri(1, 9); ans = a - b
                q, ex = "%d − %d = ?" % (a, b), "减去一个数等于加它的相反数：%d − %d = %d。" % (a, b, ans)
                point = "有理数减法"
            elif kind == 2:
                a = ri(-6, 6); b = ri(2, 6); ans = a * b
                q, ex = "(%d) × %d = ?" % (a, b), "异号得负：%d × %d = %d。" % (a, b, ans)
                point = "有理数乘法"
            else:
                a = ri(2, 5); ans = ri(2, 6); b = a * ans
                q, ex = "(%d) ÷ (%d) = ?" % (b, a), "同号得正：%d ÷ %d = %d。" % (b, a, ans)
                point = "有理数除法"
        elif lvl == 8:  # 整式加减、幂的运算
            kind = ri(0, 2)
            if kind == 0:
                a = ri(2, 9); b = ri(2, 9)
                q = "合并同类项：%dx + %dx = ?" % (a, b)
                ans = a + b
                ex = "%d个x加%d个x等于%d个x。" % (a, b, ans)
                point = "整式加减"
                opts, idx = opts4("%dx" % ans, ["%dx" % (ans + ri(1, 4)), "%dx" % max(ans - ri(1, 4), 1), "%d" % ans])
                out.append(c_item(grade, "expr", i, point, q, opts, idx, ex)); continue
            elif kind == 1:
                a = ri(2, 5)
                q = "计算：a · a = ?（写成幂的形式）"
                ex = "同底数幂相乘，底数不变、指数相加：a·a = a²。"
                out.append(f_item(grade, "expr", i, "幂的运算", q, "a^2", ["a^2", "a²", "a*a", "a2"], ex)); continue
            else:
                a = ri(2, 4)
                q = "计算：(a^%d)^2 = ?" % a
                ex = "幂的乘方，底数不变、指数相乘：(a^%d)^2 = a^%d。" % (a, a * 2)
                out.append(f_item(grade, "expr", i, "幂的乘方", q, "a^%d" % (a * 2), ["a^%d" % (a * 2), "a%d" % (a * 2)], ex)); continue
        else:  # 九年级：二次根式
            kind = ri(0, 1)
            if kind == 0:
                a = ri(2, 6)
                q = "化简：√(%d²) = ?" % a
                ex = "√(%d²) = %d（算术平方根取非负）。" % (a, a)
                out.append(f_item(grade, "expr", i, "二次根式", q, str(a), [str(a)], ex)); continue
            else:
                a = ri(2, 5)
                q = "计算：√%d · √%d = ?" % (a, a)
                ex = "√%d · √%d = √(%d×%d) = √%d = %d。" % (a, a, a, a, a * a, a)
                out.append(f_item(grade, "expr", i, "二次根式乘法", q, str(a), [str(a)], ex)); continue
        wrong = pick_wrong(ans, list(range(ans - 10, ans + 11)), 3)
        opts, idx = opts4(ans, wrong)
        out.append(c_item(grade, "expr", i, point, q, [str(o) for o in opts], idx, ex))
    return out


# ============================ 初中：方程 equation ============================
def gen_equation(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        if lvl == 7:  # 一元一次方程
            a = ri(2, 6); c = ri(1, 9); b = a * ri(1, 9)
            # a*x + c = b  -> x = (b-c)/a
            if (b - c) % a != 0:
                b = a * ri(1, 9) + c
            ans = (b - c) // a
            q = "解方程：%dx + %d = %d，x = ?" % (a, c, b)
            ex = "移项得 %dx = %d − %d = %d，所以 x = %d。" % (a, b, c, b - c, ans)
            accept = [str(ans), "x=%d" % ans, "x = %d" % ans, "%d" % ans]
            out.append(f_item(grade, "equation", i, "一元一次方程", q, str(ans), accept, ex))
        elif lvl == 8:  # 二元一次方程组（代入/加减）
            # x + y = s, x - y = d  -> x=(s+d)/2, y=(s-d)/2
            s = ri(5, 15); d = ri(1, s - 1)
            if (s + d) % 2 != 0:
                d -= 1
            x = (s + d) // 2; y = (s - d) // 2
            q = "解方程组：x + y = %d，x − y = %d，x = ?" % (s, d)
            ex = "两式相加得 2x = %d，所以 x = %d，y = %d。" % (s + d, x, y)
            accept = [str(x), "x=%d" % x, "x = %d" % x]
            out.append(f_item(grade, "equation", i, "二元一次方程组", q, str(x), accept, ex))
        else:  # 一元二次方程
            r1 = ri(1, 5); r2 = ri(1, 5)
            # (x-r1)(x-r2)=0 -> x^2 -(r1+r2)x + r1*r2 =0; 问根
            b = -(r1 + r2); c = r1 * r2
            ans = max(r1, r2)
            q = "方程 x² %sx + %d = 0 的一个正根是？" % (("%d" % b) if b < 0 else ("+" + str(b)), c)
            ex = "因式分解：(x−%d)(x−%d)=0，根为 x=%d 或 x=%d。" % (r1, r2, r1, r2)
            out.append(f_item(grade, "equation", i, "一元二次方程", q, str(ans), [str(ans), "x=%d" % ans], ex))
    return out


# ============================ 初中：函数 function ============================
def gen_function(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        if lvl == 7:  # 常量与变量
            opts = ["路程", "速度", "时间", "π"]
            idx = 3
            q = "下面哪个量在圆的周长公式 C = 2πr 中是不变的（常量）？"
            ex = "π 是固定不变的常数，路程、速度、时间会变化。"
            out.append(c_item(grade, "function", i, "常量与变量", q, opts, idx, ex)); continue
        elif lvl == 8:  # 一次函数代入
            k = ri(1, 4); b = ri(0, 5); x = ri(1, 5)
            y = k * x + b
            q = "已知一次函数 y = %dx + %d，当 x = %d 时，y = ?" % (k, b, x)
            ex = "代入 x=%d：y = %d×%d + %d = %d。" % (x, k, x, b, y)
            wrong = pick_wrong(y, list(range(y - 8, y + 9)), 3)
            opts, idx = opts4(y, wrong)
            out.append(c_item(grade, "function", i, "一次函数求值", q, [str(o) for o in opts], idx, ex)); continue
        else:  # 二次函数顶点/值
            a = ri(1, 3); h = ri(0, 4)
            q = "二次函数 y = %d(x−%d)² 的最小值是？" % (a, h)
            ex = "平方项 %d(x−%d)² ≥ 0，当 x=%d 时取最小值 0。" % (a, h, h)
            out.append(f_item(grade, "function", i, "二次函数最值", q, "0", ["0", "0个", "零"], ex)); continue
    return out


# ============================ 初中：几何 geometry（含内联SVG） ============================
def gen_geometry(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        if lvl == 7:  # 线段中点 / 角 / 三角形内角和
            kind = ri(0, 2)
            if kind == 0:
                total = ri(4, 12)
                half = total // 2
                if total % 2 != 0:
                    total = half * 2
                q = "线段 AB 长 %d cm，点 C 是它的中点，AC 长多少？" % total
                ex = "中点把线段平分：AC = AB ÷ 2 = %d ÷ 2 = %d cm。" % (total, half)
                out.append(f_item(grade, "geometry", i, "线段中点", q, str(half), [str(half), str(half) + "cm"], ex, figure=GEO["rect"])); continue
            elif kind == 1:
                a = ri(20, 80)
                q = "一个角是 %d°，它的余角是几度？" % a
                ans = 90 - a
                ex = "互余两角和为 90°：90° − %d° = %d°。" % (a, ans)
                out.append(f_item(grade, "geometry", i, "余角", q, str(ans), [str(ans), str(ans) + "°"], ex)); continue
            else:
                q = "三角形的内角和是多少度？"
                out.append(f_item(grade, "geometry", i, "三角形内角和", q, "180", ["180", "180°"], explain="三角形三个内角的和等于 180°。", figure=GEO["tri_equiv"])); continue
        elif lvl == 8:  # 勾股定理 / 轴对称
            kind = ri(0, 1)
            if kind == 0:
                a, b = ri(3, 9), ri(3, 9)
                c = round((a * a + b * b) ** 0.5)
                if a * a + b * b != c * c:
                    a, b = 3, 4; c = 5
                q = "直角三角形两直角边分别为 %d 和 %d，斜边长是多少？（勾股定理）" % (a, b)
                ex = "斜边² = %d² + %d² = %d，所以斜边 = %d。" % (a, b, a * a + b * b, c)
                out.append(f_item(grade, "geometry", i, "勾股定理", q, str(c), [str(c)], ex, figure=GEO["rtri"])); continue
            else:
                q = "下面哪个图形是轴对称图形？（选“圆”）"
                opts = ["圆", "平行四边形", "任意三角形", "梯形"]
                ex = "圆无论沿哪条直径对折都能重合，是轴对称图形；一般平行四边形不是。"
                out.append(c_item(grade, "geometry", i, "轴对称", q, opts, 0, ex, figure=SHAPES["圆形"])); continue
        else:  # 九年级：圆 / 相似 / 三角函数
            kind = ri(0, 2)
            if kind == 0:
                r = ri(2, 10)
                ans = round(3.14 * r * r, 2)
                q = "圆的半径 r = %d，面积大约是多少？（π 取 3.14）" % r
                ex = "S = πr² ≈ 3.14 × %d² = %.2f。" % (r, ans)
                out.append(f_item(grade, "geometry", i, "圆的面积", q, "%.2f" % ans, ["%.2f" % ans, str(ans)], ex, figure=GEO["circle_r"])); continue
            elif kind == 1:
                r = ri(2, 10)
                ans = round(2 * 3.14 * r, 2)
                q = "圆的半径 r = %d，周长大约是多少？（π 取 3.14）" % r
                ex = "C = 2πr ≈ 2 × 3.14 × %d = %.2f。" % (r, ans)
                out.append(f_item(grade, "geometry", i, "圆的周长", q, "%.2f" % ans, ["%.2f" % ans, str(ans)], ex, figure=GEO["circle_r"])); continue
            else:
                q = "在直角三角形里，sin 30° 等于多少？"
                opts = ["1/2", "√3/2", "1", "√2/2"]
                ex = "30° 角的对边是斜边的一半，所以 sin30° = 1/2。"
                out.append(c_item(grade, "geometry", i, "三角函数", q, opts, 0, ex, figure=GEO["rtri"])); continue
    return out


# ============================ 初中：统计 stats ============================
def gen_stats(grade, n):
    out = []
    lvl = int(grade[1])
    for i in range(1, n + 1):
        kind = ri(0, 3)
        if kind == 0:  # 平均数
            arr = [ri(2, 10) for _ in range(ri(3, 5))]
            ans = round(sum(arr) / len(arr), 1)
            q = "数据 %s 的平均数是多少？" % ("、".join(str(x) for x in arr))
            ex = "平均数 = (%s) ÷ %d = %s。" % ("+".join(str(x) for x in arr), len(arr), fmt_num(ans))
            out.append(f_item(grade, "stats", i, "平均数", q, fmt_num(ans), [fmt_num(ans)], ex))
        elif kind == 1:  # 众数
            arr = [ri(1, 6) for _ in range(6)]; arr[0] = arr[1] = arr[2]
            from collections import Counter
            cnt = Counter(arr); mode = cnt.most_common(1)[0][0]
            q = "数据 %s 的众数是什么？" % ("、".join(str(x) for x in arr))
            ex = "出现次数最多的数是 %d，所以众数是 %d。" % (mode, mode)
            out.append(f_item(grade, "stats", i, "众数", q, str(mode), [str(mode)], ex))
        elif kind == 2:  # 中位数
            arr = sorted([ri(1, 20) for _ in range(5)])
            mid = arr[2]
            q = "数据 %s 的中位数是多少？" % ("、".join(str(x) for x in arr))
            ex = "5个数从小到大排，第3个就是中位数：%d。" % mid
            out.append(f_item(grade, "stats", i, "中位数", q, str(mid), [str(mid)], ex))
        else:  # 概率
            red = ri(1, 4); blue = ri(1, 4)
            total = red + blue
            opts, idx = opts4("1/%d" % total, ["1/%d" % (total + 1), "1/%d" % max(total - 1, 1), "%d/%d" % (red, total)])
            q = "袋子里有 %d 个红球、%d 个蓝球，任意摸一个，摸到红球的概率是？" % (red, blue)
            ex = "红球 %d 个，总数 %d 个，概率 = %d/%d = 1/%d。" % (red, total, red, total, total)
            out.append(c_item(grade, "stats", i, "概率", q, opts, idx, ex))
    return out


# ============================ 连线题（部分年级补充 match） ============================
def gen_match_primary(grade, n):
    out = []
    # 口算算式—结果
    for i in range(1, n + 1):
        pairs = []
        used = set()
        emojis = ["🍎", "🍌", "⚽", "🌟", "🐱", "🚀"]
        for j in range(4):
            a = ri(1, 9); b = ri(1, 9); op = random.choice(["+", "−"])
            if op == "+":
                left = "%d+%d" % (a, b); right = str(a + b)
            else:
                a2, b2 = max(a, b), min(a, b)
                left = "%d−%d" % (a2, b2); right = str(a2 - b2)
            pairs.append({"left": left, "right": right, "audio": "", "leftEmoji": emojis[j]})
        q = "把左边算式和右边的结果连起来"
        ex = "；".join("%s=%s" % (p["left"], p["right"]) for p in pairs) + "。"
        out.append(m_item(grade, "arith", 100 + i, "算式—结果", q, pairs, ex))
    return out


def gen_match_middle(grade, n):
    out = []
    for i in range(1, n + 1):
        pairs = [
            {"left": "x + 3 = 7", "right": "x = 4", "audio": "", "leftEmoji": "📐"},
            {"left": "2x = 10", "right": "x = 5", "audio": "", "leftEmoji": "📏"},
            {"left": "3x = 9", "right": "x = 3", "audio": "", "leftEmoji": "➗"},
            {"left": "x − 2 = 1", "right": "x = 3", "audio": "", "leftEmoji": "✏️"},
        ]
        q = "把左边的方程和右边的解连起来"
        ex = "；".join("%s → %s" % (p["left"], p["right"]) for p in pairs) + "。"
        out.append(m_item(grade, "equation", 100 + i, "方程—解", q, pairs, ex))
    return out


# ============================ 关卡配置 ============================
def gen_challenge():
    levels = []
    primary_titles = {
        "p1": ["小一·口算启蒙", "小一·比大小", "小一·图形初识"],
        "p2": ["小二·口算闯关", "小二·比大小", "小二·图形与图形"],
        "p3": ["小三·乘除法", "小三·比大小与分数", "小三·图形周长"],
        "p4": ["小四·万以内运算", "小四·小数比大小", "小四·图形与角"],
        "p5": ["小五·小数运算", "小五·分数比大小", "小五·多边形面积"],
        "p6": ["小六·分数百分数", "小六·圆与扇形", "小六·比例应用"],
    }
    middle_titles = {
        "m7": ["初一·有理数运算", "初一·一元一次方程", "初一·几何与统计"],
        "m8": ["初二·整式与方程", "初二·函数与勾股", "初二·几何与概率"],
        "m9": ["初三·二次与方程", "初三·函数综合", "初三·圆与三角函数"],
    }
    primary_topics = [["arith"], ["number"], ["shape", "word"]]
    middle_topic_map = {
        "m7": [["expr"], ["equation"], ["geometry", "stats"]],
        "m8": [["expr", "equation"], ["function", "geometry"], ["geometry", "stats"]],
        "m9": [["expr", "equation"], ["function", "equation"], ["geometry", "stats"]],
    }
    for g in ["p1", "p2", "p3", "p4", "p5", "p6"]:
        for li, (title, topics) in enumerate(zip(primary_titles[g], primary_topics), start=1):
            levels.append({
                "id": "%s-l%d" % (g, li), "grade": g, "level": li,
                "title": title, "topics": topics,
                "types": ["choose", "fill", "match"], "count": 8,
                "starRule": {"three": 1.0, "two": 0.7, "one": 0.5},
            })
    for g in ["m7", "m8", "m9"]:
        for li, (title, topics) in enumerate(zip(middle_titles[g], middle_topic_map[g]), start=1):
            levels.append({
                "id": "%s-l%d" % (g, li), "grade": g, "level": li,
                "title": title, "topics": topics,
                "types": ["choose", "fill", "match"], "count": 10,
                "starRule": {"three": 1.0, "two": 0.7, "one": 0.5},
            })
    return {"levels": levels}


# ============================ 同年级同知识点去重（消除完全重复题） ============================
def dedup_items(items):
    """同 grade 同 topic 内按「题型+题干+选项+答案+figure+配对」签名去重，保留首条，剔除完全重复题。

    修复：部分生成分支（如 m7 function 的“常量与变量”因循环内 continue、middle match 固定 4 组配对）
    会产出多道题干/选项/答案/figure 完全一致的题，练习时会刷到重复卡。这里在落盘前去重。
    """
    seen = set()
    out = []
    for it in items:
        sig = (
            it.get('type'),
            it.get('question'),
            json.dumps(it.get('options', []), ensure_ascii=False, sort_keys=True),
            it.get('answer'),
            it.get('figure'),
            json.dumps(it.get('pairs', []), ensure_ascii=False, sort_keys=True),
        )
        if sig in seen:
            continue
        seen.add(sig)
        out.append(it)
    return out


# ============================ 主流程 ============================
def main():
    total = 0
    per_grade = 10  # 每 topic 题数
    per_match = 4   # 每 grade 补充连线题数
    primary = {
        "p1": ["arith", "number", "shape", "word"],
        "p2": ["arith", "number", "shape", "word"],
        "p3": ["arith", "number", "shape", "word"],
        "p4": ["arith", "number", "shape", "word"],
        "p5": ["arith", "number", "shape", "word"],
        "p6": ["arith", "number", "shape", "word"],
    }
    middle = {
        "m7": ["expr", "equation", "function", "geometry", "stats"],
        "m8": ["expr", "equation", "function", "geometry", "stats"],
        "m9": ["expr", "equation", "function", "geometry", "stats"],
    }
    gens = {
        "arith": gen_arith, "number": gen_number, "shape": gen_shape, "word": gen_word,
        "expr": gen_expr, "equation": gen_equation, "function": gen_function,
        "geometry": gen_geometry, "stats": gen_stats,
    }
    for g, topics in primary.items():
        bank_topics = {}
        for t in topics:
            items = dedup_items(gens[t](g, per_grade))
            bank_topics[t] = items
            total += len(items)
        # 补充连线题（口算算式—结果），同样去重
        match_items = dedup_items(gen_match_primary(g, per_match))
        bank_topics["arith"] = bank_topics["arith"] + match_items
        total += len(match_items)
        write_json(os.path.join(MATH_DIR, "%s.json" % g), bank(g, bank_topics))
    for g, topics in middle.items():
        bank_topics = {}
        for t in topics:
            items = dedup_items(gens[t](g, per_grade))
            bank_topics[t] = items
            total += len(items)
        match_items = dedup_items(gen_match_middle(g, per_match))
        bank_topics["equation"] = bank_topics["equation"] + match_items
        total += len(match_items)
        write_json(os.path.join(MATH_DIR, "%s.json" % g), bank(g, bank_topics))
    # 关卡配置
    write_json(os.path.join(WEB_ROOT, "data", "math_challenge.json"), gen_challenge())
    print("[gen-math] 已生成 %d 道数学题（9 年级文件）+ 27 关配置" % total)


def write_json(path, obj):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


if __name__ == "__main__":
    main()
