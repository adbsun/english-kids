#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 web/data/ch/*.json 与 web/data/ch_challenge.json —— 真实贴合课标的语文题。

仅用 Python3 标准库（random/json/os）。每题答案均由程序计算/校验。
总题量 = 拼音70 + 识字70 + 词语80 + 古诗文100 + 阅读30 = 350+；闯关 = 27 关。

用法：python3 web/tools/gen_ch_data.py
"""

import json
import os
import random

SEED = 20260720
random.seed(SEED)

HERE = os.path.dirname(os.path.abspath(__file__))
WEB_ROOT = os.path.dirname(HERE)
CH_DIR = os.path.join(WEB_ROOT, "data", "ch")
os.makedirs(CH_DIR, exist_ok=True)

# ===== 数据词库（下方 BANKS_HERE 占位处注入） =====
SHENGMU = ["b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x",
           "zh", "ch", "sh", "r", "z", "c", "s", "y", "w"]
YUNMU = ["a", "o", "e", "i", "u", "ü", "ai", "ei", "ui", "ao", "ou", "iu", "ie",
         "üe", "er", "an", "en", "in", "un", "ün", "ang", "eng", "ing", "ong"]
ZHENGTI = ["zhi", "chi", "shi", "ri", "zi", "ci", "si", "yi", "wu", "yu",
           "ye", "yue", "yuan", "yin", "yun", "ying"]
PINYIN_HANZI = {
    "mā ma": "妈妈", "bà ba": "爸爸", "gē ge": "哥哥", "dì di": "弟弟",
    "nǎi nai": "奶奶", "yé ye": "爷爷", "huā": "花", "niǎo": "鸟", "yú": "鱼",
    "mǎ": "马", "niú": "牛", "yáng": "羊", "māo": "猫", "gǒu": "狗", "rì": "日",
    "yuè": "月", "shuǐ": "水", "huǒ": "火", "shān": "山", "shù": "树", "cǎo": "草",
    "fēng": "风", "dà": "大", "xiǎo": "小", "hǎo": "好", "rén": "人", "kǒu": "口",
    "shǒu": "手", "tiān": "天", "dì": "地", "yǔ": "雨", "xuě": "雪", "yún": "云",
    "chē": "车", "mén": "门", "shū": "书", "bǐ": "笔", "mǐ": "米", "hóng": "红",
    "lǜ": "绿", "bái": "白", "hēi": "黑", "píng guǒ": "苹果", "xiāng jiāo": "香蕉",
    "mù tou": "木头", "huǒ chē": "火车", "xiǎo niǎo": "小鸟", "shuǐ guǒ": "水果",
}
HANZI_PINYIN = {
    "妈": "mā", "爸": "bà", "哥": "gē", "弟": "dì", "奶": "nǎi", "爷": "yé",
    "花": "huā", "鸟": "niǎo", "鱼": "yú", "马": "mǎ", "牛": "niú", "羊": "yáng",
    "猫": "māo", "狗": "gǒu", "日": "rì", "月": "yuè", "水": "shuǐ", "火": "huǒ",
    "山": "shān", "树": "shù", "草": "cǎo", "风": "fēng", "大": "dà", "小": "xiǎo",
    "好": "hǎo", "人": "rén", "口": "kǒu", "手": "shǒu", "天": "tiān", "地": "dì",
    "雨": "yǔ", "雪": "xuě", "云": "yún", "车": "chē", "门": "mén", "书": "shū",
    "笔": "bǐ", "米": "mǐ", "红": "hóng", "绿": "lǜ", "白": "bái", "黑": "hēi",
}
HANZI_STROKES = {
    "一": 1, "二": 2, "三": 3, "十": 2, "八": 2, "人": 2, "大": 3, "木": 4,
    "水": 4, "火": 4, "中": 4, "山": 3, "口": 3, "日": 4, "月": 4, "明": 8,
    "好": 6, "妈": 6, "爸": 8, "花": 7, "鸟": 5, "马": 3, "牛": 4, "羊": 6,
    "鱼": 8, "上": 3, "下": 3, "小": 3, "少": 4, "天": 4, "云": 4, "雨": 8,
    "风": 4, "车": 4, "门": 3, "书": 4, "笔": 10, "米": 6, "红": 6, "绿": 11,
    "白": 5, "黑": 12, "王": 4, "石": 5, "田": 5, "力": 2, "女": 3, "子": 3,
    "不": 4, "了": 2, "我": 7, "你": 7, "他": 5, "们": 5, "来": 7, "去": 5,
    "出": 5, "入": 2, "左": 5, "右": 5, "千": 3, "干": 3, "土": 3, "士": 3,
}
HANZI_BUSHOU = {
    "妈": "女", "好": "女", "姐": "女", "妹": "女", "爸": "父", "爷": "父",
    "哥": "口", "花": "艹", "草": "艹", "菜": "艹", "树": "木", "林": "木",
    "桃": "木", "明": "日", "时": "日", "晴": "日", "河": "氵", "海": "氵",
    "湖": "氵", "江": "氵", "打": "扌", "抱": "扌", "拍": "扌", "说": "讠",
    "话": "讠", "读": "讠", "跑": "⻊", "跳": "⻊", "踢": "⻊", "鸟": "鸟",
    "马": "马", "鱼": "鱼", "你": "亻", "他": "亻", "们": "亻", "红": "纟",
    "绿": "纟", "纸": "纟", "笔": "竹",
}
CONFUSE = [
    ["己", "已", "巳"], ["人", "入", "八"], ["午", "牛"], ["刀", "力"],
    ["土", "士"], ["未", "末"], ["天", "无"], ["千", "干"], ["大", "太"],
    ["白", "自"], ["石", "右"], ["王", "玉"], ["鸟", "乌"], ["晴", "睛"],
    ["抱", "跑"], ["休", "体"], ["问", "间"], ["外", "处"], ["李", "季"],
    ["瓜", "爪"], ["贝", "见"], ["今", "令"],
]
DUOYIN = [
    ("银行", "háng", "xíng"), ("种地", "zhòng", "zhǒng"), ("长大", "zhǎng", "cháng"),
    ("快乐", "lè", "yuè"), ("喝水", "hē", "hè"), ("差别", "chā", "chà"),
    ("还好", "hái", "huán"), ("重新", "chóng", "zhòng"), ("教室", "jiào", "jiāo"),
    ("信号", "hào", "háo"), ("白发", "bái", "bó"), ("音乐", "yuè", "lè"),
]
PRIMARY_GRADES = ["p1", "p2", "p3", "p4", "p5", "p6"]
NEAR = [
    ("大", "巨大"), ("小", "微小"), ("快", "迅速"), ("慢", "缓慢"),
    ("美丽", "漂亮"), ("高兴", "开心"), ("温暖", "暖和"), ("寒冷", "冰冷"),
    ("朋友", "伙伴"), ("帮助", "帮忙"), ("认真", "仔细"), ("干净", "整洁"),
    ("安静", "寂静"), ("开始", "开端"), ("结束", "完毕"), ("喜欢", "喜爱"),
    ("明亮", "光亮"), ("黑暗", "漆黑"), ("伤心", "难过"), ("本领", "本事"),
    ("立刻", "马上"), ("忽然", "突然"), ("办法", "方法"), ("高兴", "快乐"),
]
FAR = [
    ("大", "小"), ("多", "少"), ("上", "下"), ("左", "右"), ("前", "后"),
    ("冷", "热"), ("黑", "白"), ("快", "慢"), ("高", "矮"), ("胖", "瘦"),
    ("哭", "笑"), ("早", "晚"), ("远", "近"), ("新", "旧"), ("生", "死"),
    ("对", "错"), ("好", "坏"), ("美", "丑"), ("来", "去"), ("开", "关"),
    ("进", "出"), ("男", "女"), ("真", "假"), ("光明", "黑暗"), ("高兴", "难过"),
]
IDIOM_BLANKS = [
    ("十", "十全十美", "__ 全十美"), ("十", "十全十美", "十全 __ 美"),
    ("一", "一心一意", "__ 心一意"), ("心", "一心一意", "一 __ 一意"),
    ("五", "五颜六色", "__ 颜六色"), ("十", "五光十色", "五光 __ 色"),
    ("四", "四通八达", "__ 通八达"), ("五", "五光十色", "__ 光十色"),
    ("三", "三言两语", "__ 言两语"), ("七", "七上八下", "__ 上八下"),
    ("四", "四面八方", "__ 面八方"), ("五", "五花八门", "__ 花八门"),
    ("三", "三顾茅庐", "__ 顾茅庐"), ("一", "一鸣惊人", "__ 鸣惊人"),
    ("一", "一望无际", "__ 望无际"), ("六", "六神无主", "__ 神无主"),
    ("七", "七嘴八舌", "__ 嘴八舌"), ("九", "九牛一毛", "__ 牛一毛"),
    ("十", "十拿九稳", "__ 拿九稳"), ("四", "四海为家", "__ 海为家"),
    ("一", "一言为定", "__ 言为定"), ("一", "一丝不苟", "__ 丝不苟"),
    ("百", "百发百中", "__ 发百中"), ("千", "千军万马", "__ 军万马"),
    ("万", "万水千山", "__ 水千山"), ("自", "自由自在", "__ 由自在"),
    ("无", "无影无踪", "__ 影无踪"), ("各", "各种各样", "__ 种各样"),
    ("七", "七零八落", "__ 零八落"), ("千", "千方百计", "__ 方百计"),
]
ZUCI = {
    "花": ["花朵", "花草", "花园"], "水": ["水果", "河水", "喝水"], "火": ["火山", "火光", "大火"],
    "风": ["风车", "大风", "风景"], "天": ["天空", "天气", "春天"], "山": ["高山", "山上", "大山"],
    "门": ["大门", "门口", "门牙"], "书": ["书本", "书包", "读书"], "车": ["火车", "汽车", "车门"],
    "红": ["红色", "红花", "红日"], "白": ["白天", "白云", "白米"], "马": ["马车", "白马", "小马"],
    "鸟": ["小鸟", "飞鸟", "鸟窝"], "木": ["木头", "树木", "木马"], "日": ["日子", "日出", "日记"],
    "月": ["月亮", "月牙", "明月"], "心": ["开心", "心里", "爱心"], "手": ["手心", "双手", "大手"],
    "牙": ["牙齿", "月牙", "门牙"], "雨": ["雨水", "下雨", "雨天"], "云": ["白云", "云朵", "乌云"],
    "石": ["石头", "石子", "宝石"], "王": ["王子", "国王", "大王"],
}
XUANCI = [
    ("教室里很（安静 热闹），同学们在看书。", "安静", "热闹"),
    ("春天到了，花儿（开放 关闭）了。", "开放", "关闭"),
    ("小鸟在树上（唱歌 睡觉）。", "唱歌", "睡觉"),
    ("妈妈的眼睛（明亮 黑暗）又温柔。", "明亮", "黑暗"),
    ("我们（认真 马虎）地写作业。", "认真", "马虎"),
    ("他（高兴 难过）地笑了。", "高兴", "难过"),
    ("这道题很（简单 困难），我会做。", "简单", "困难"),
    ("妹妹把玩具（整理 弄乱）得整整齐齐。", "整理", "弄乱"),
    ("太阳从（东方 西方）升起。", "东方", "西方"),
    ("我们要（爱护 破坏）花草树木。", "爱护", "破坏"),
    ("夜晚，天空（黑暗 明亮）下来。", "黑暗", "明亮"),
    ("哥哥（高兴 生气）地收下了礼物。", "高兴", "生气"),
]
POEMS = [
    {"title": "静夜思", "author": "李白", "dynasty": "唐",
     "lines": ["床前明月光", "疑是地上霜", "举头望明月", "低头思故乡"]},
    {"title": "春晓", "author": "孟浩然", "dynasty": "唐",
     "lines": ["春眠不觉晓", "处处闻啼鸟", "夜来风雨声", "花落知多少"]},
    {"title": "咏柳", "author": "贺知章", "dynasty": "唐",
     "lines": ["碧玉妆成一树高", "万条垂下绿丝绦", "不知细叶谁裁出", "二月春风似剪刀"]},
    {"title": "登鹳雀楼", "author": "王之涣", "dynasty": "唐",
     "lines": ["白日依山尽", "黄河入海流", "欲穷千里目", "更上一层楼"]},
    {"title": "悯农", "author": "李绅", "dynasty": "唐",
     "lines": ["锄禾日当午", "汗滴禾下土", "谁知盘中餐", "粒粒皆辛苦"]},
    {"title": "古朗月行", "author": "李白", "dynasty": "唐",
     "lines": ["小时不识月", "呼作白玉盘", "又疑瑶台镜", "飞在青云端"]},
    {"title": "村居", "author": "高鼎", "dynasty": "清",
     "lines": ["草长莺飞二月天", "拂堤杨柳醉春烟", "儿童散学归来早", "忙趁东风放纸鸢"]},
    {"title": "小池", "author": "杨万里", "dynasty": "宋",
     "lines": ["泉眼无声惜细流", "树阴照水爱晴柔", "小荷才露尖尖角", "早有蜻蜓立上头"]},
    {"title": "晓出净慈寺送林子方", "author": "杨万里", "dynasty": "宋",
     "lines": ["毕竟西湖六月中", "风光不与四时同", "接天莲叶无穷碧", "映日荷花别样红"]},
    {"title": "赋得古原草送别", "author": "白居易", "dynasty": "唐",
     "lines": ["离离原上草", "一岁一枯荣", "野火烧不尽", "春风吹又生"]},
    {"title": "绝句", "author": "杜甫", "dynasty": "唐",
     "lines": ["两个黄鹂鸣翠柳", "一行白鹭上青天", "窗含西岭千秋雪", "门泊东吴万里船"]},
    {"title": "江雪", "author": "柳宗元", "dynasty": "唐",
     "lines": ["千山鸟飞绝", "万径人踪灭", "孤舟蓑笠翁", "独钓寒江雪"]},
    {"title": "寻隐者不遇", "author": "贾岛", "dynasty": "唐",
     "lines": ["松下问童子", "言师采药去", "只在此山中", "云深不知处"]},
    {"title": "池上", "author": "白居易", "dynasty": "唐",
     "lines": ["小娃撑小艇", "偷采白莲回", "不解藏踪迹", "浮萍一道开"]},
    {"title": "梅花", "author": "王安石", "dynasty": "宋",
     "lines": ["墙角数枝梅", "凌寒独自开", "遥知不是雪", "为有暗香来"]},
    {"title": "望庐山瀑布", "author": "李白", "dynasty": "唐",
     "lines": ["日照香炉生紫烟", "遥看瀑布挂前川", "飞流直下三千尺", "疑是银河落九天"]},
    {"title": "夜宿山寺", "author": "李白", "dynasty": "唐",
     "lines": ["危楼高百尺", "手可摘星辰", "不敢高声语", "恐惊天上人"]},
    {"title": "敕勒歌", "author": "北朝民歌", "dynasty": "北朝",
     "lines": ["敕勒川", "阴山下", "天似穹庐", "笼盖四野", "天苍苍", "野茫茫", "风吹草低见牛羊"]},
    {"title": "咏鹅", "author": "骆宾王", "dynasty": "唐",
     "lines": ["鹅鹅鹅", "曲项向天歌", "白毛浮绿水", "红掌拨清波"]},
    {"title": "风", "author": "李峤", "dynasty": "唐",
     "lines": ["解落三秋叶", "能开二月花", "过江千尺浪", "入竹万竿斜"]},
]
MIDDLE_POEMS = [
    {"title": "观沧海", "author": "曹操", "dynasty": "汉",
     "lines": ["东临碣石", "以观沧海", "水何澹澹", "山岛竦峙"]},
    {"title": "次北固山下", "author": "王湾", "dynasty": "唐",
     "lines": ["客路青山外", "行舟绿水前", "潮平两岸阔", "风正一帆悬"]},
    {"title": "闻王昌龄左迁龙标遥有此寄", "author": "李白", "dynasty": "唐",
     "lines": ["杨花落尽子规啼", "闻道龙标过五溪", "我寄愁心与明月", "随君直到夜郎西"]},
    {"title": "天净沙·秋思", "author": "马致远", "dynasty": "元",
     "lines": ["枯藤老树昏鸦", "小桥流水人家", "古道西风瘦马", "断肠人在天涯"]},
    {"title": "论语十二章", "author": "孔子", "dynasty": "春秋",
     "lines": ["学而时习之", "不亦说乎", "有朋自远方来", "不亦乐乎"]},
    {"title": "陋室铭", "author": "刘禹锡", "dynasty": "唐",
     "lines": ["山不在高", "有仙则名", "水不在深", "有龙则灵"]},
    {"title": "爱莲说", "author": "周敦颐", "dynasty": "宋",
     "lines": ["出淤泥而不染", "濯清涟而不妖"]},
    {"title": "登飞来峰", "author": "王安石", "dynasty": "宋",
     "lines": ["飞来山上千寻塔", "闻说鸡鸣见日升", "不畏浮云遮望眼", "自缘身在最高层"]},
    {"title": "游山西村", "author": "陆游", "dynasty": "宋",
     "lines": ["莫笑农家腊酒浑", "丰年留客足鸡豚", "山重水复疑无路", "柳暗花明又一村"]},
    {"title": "己亥杂诗", "author": "龚自珍", "dynasty": "清",
     "lines": ["浩荡离愁白日斜", "吟鞭东指即天涯", "落红不是无情物", "化作春泥更护花"]},
    {"title": "岳阳楼记", "author": "范仲淹", "dynasty": "宋",
     "lines": ["先天下之忧而忧", "后天下之乐而乐"]},
    {"title": "桃花源记", "author": "陶渊明", "dynasty": "东晋",
     "lines": ["忽逢桃花林", "夹岸数百步", "芳草鲜美", "落英缤纷"]},
]
WENYAN = [
    {"title": "司马光", "passage": "群儿戏于庭，一儿登瓮，足跌没水中。众皆弃去，光持石击瓮破之，水迸，儿得活。",
     "questions": [("司马光用什么办法救了小伙伴？", ["用石头砸破水缸", "跳进水里", "去找大人"], 0, "光持石击瓮破之。"),
                   ("这个故事说明司马光是个怎样的孩子？", ["聪明勇敢", "胆小怕事", "粗心大意"], 0, "他临危不乱，想出好办法。")],
     "explain": "司马光砸破水缸放水救友，机智勇敢。"},
    {"title": "王戎不取道旁李", "passage": "王戎七岁，尝与诸小儿游。看道边李树多子折枝，诸儿竞走取之，唯戎不动。人问之，答曰：‘树在道边而多子，此必苦李。’取之信然。",
     "questions": [("王戎为什么不摘路边的李子？", ["他认为李子是苦的", "他够不着", "他不喜欢吃"], 0, "树在道边而多子，此必苦李。"),
                   ("这个故事说明王戎？", ["善于观察思考", "不爱动", "贪吃"], 0, "他通过观察做出正确判断。")],
     "explain": "道边李树果实多却无人摘，必是苦李。"},
    {"title": "守株待兔", "passage": "宋人有耕者。田中有株，兔走触株，折颈而死。因释其耒而守株，冀复得兔。兔不可复得，而身为宋国笑。",
     "questions": [("农夫为什么守在树桩旁？", ["希望再捡到撞死的兔子", "休息", "睡觉"], 0, "冀复得兔。"),
                   ("这个故事告诉我们？", ["不能存侥幸心理", "要勤快种地", "兔子很多"], 0, "不劳而获只是偶然。")],
     "explain": "偶然捡到一次兔子，不能当常态。"},
    {"title": "曹冲称象", "passage": "曹冲年少聪慧。孙权曾致巨象，太祖欲知其斤重，访之群下，莫能出其理。冲曰：‘置象大船之上，而刻其水痕所至，称物以载之，则校可知矣。’",
     "questions": [("曹冲用什么办法称象？", ["用船和水痕", "用大秤", "用绳子"], 0, "把象放船上，刻水位，再用石头比。"),
                   ("曹冲是个怎样的孩子？", ["聪明爱动脑", "力气大", "调皮"], 0, "他巧妙解决了难题。")],
     "explain": "曹冲以船代秤，利用浮力称象。"},
    {"title": "精卫填海", "passage": "炎帝之少女，名曰女娃。女娃游于东海，溺而不返，故为精卫，常衔西山之木石，以堙于东海。",
     "questions": [("精卫原来是？", ["炎帝的女儿女娃", "一只鸟", "东海龙王"], 0, "炎帝之少女，名曰女娃。"),
                   ("精卫衔木石想做什么？", ["填平东海", "造船", "玩耍"], 0, "以堙于东海。")],
     "explain": "精卫化鸟衔石填海，意志坚强。"},
    {"title": "狐假虎威", "passage": "虎求百兽而食之，得狐。狐曰：‘子无敢食我也！天帝使我长百兽。’虎以为然，故遂与之行，兽见之皆走。虎不知兽畏己而走也。",
     "questions": [("百兽看见狐狸和老虎为什么逃跑？", ["它们怕的是老虎", "怕狐狸", "不怕"], 0, "兽畏虎而走。"),
                   ("“狐假虎威”比喻？", ["借别人势力吓人", "勇敢", "聪明"], 0, "狐狸借老虎的威风吓唬百兽。")],
     "explain": "狐狸借老虎威风，比喻仗势欺人。"},
    {"title": "自相矛盾", "passage": "楚人有鬻盾与矛者，誉之曰：‘吾盾之坚，物莫能陷也。’又誉其矛曰：‘吾矛之利，于物无不陷也。’或曰：‘以子之矛陷子之盾，何如？’其人弗能应也。",
     "questions": [("这个人在卖什么？", ["盾和矛", "剑", "弓"], 0, "鬻盾与矛者。"),
                   ("为什么他答不上来？", ["因为话前后矛盾", "他不会说话", "他忘了"], 0, "矛能穿盾，盾又不能被穿，自相矛盾。")],
     "explain": "说话做事不能前后抵触。"},
    {"title": "刻舟求剑", "passage": "楚人有涉江者，其剑自舟中坠于水，遽契其舟曰：‘是吾剑之所从坠。’舟止，从其所契者入水求之。舟已行矣，而剑不行，求剑若此，不亦惑乎？",
     "questions": [("那个人在船上刻记号是为了？", ["记住剑掉下的位置", "画画", "玩"], 0, "是吾剑之所从坠。"),
                   ("他能找到剑吗？", ["不能，船走了剑没走", "能", "也许能"], 0, "舟已行，剑不行，找不到。")],
     "explain": "情况变了，办法也要变。"},
    {"title": "掩耳盗铃", "passage": "范氏之亡也，百姓有得钟者，欲负而走，则钟大不可负，以椎毁之，钟况然有音，恐人闻之而夺己也，遽掩其耳。",
     "questions": [("偷钟人为什么捂住自己的耳朵？", ["以为别人也听不见", "耳朵疼", "好玩"], 0, "恐人闻之而夺己，掩其耳。"),
                   ("这个故事说明？", ["自欺欺人", "聪明", "勇敢"], 0, "捂自己耳朵不能让别人听不见。")],
     "explain": "自己骗自己，没有用。"},
    {"title": "铁杵成针", "passage": "磨针溪，在眉州象耳山下。世传李太白读书山中，未成，弃去。过小溪，逢老媪方磨铁杵，问之，曰：‘欲作针。’太白感其意，还卒业。",
     "questions": [("老奶奶在磨什么？", ["铁杵（铁棒）", "针", "石头"], 0, "方磨铁杵。"),
                   ("李白后来怎样了？", ["回去完成了学业", "离开了", "忘了"], 0, "感其意，还卒业。")],
     "explain": "只要有恒心，铁棒也能磨成针。"},
]
YUEDU_PASSAGES = [
    {"passage": "小猫跟着妈妈去河边钓鱼。它一会儿追蝴蝶，一会儿捉蜻蜓，一条鱼也没钓到。", "point": "阅读理解",
     "questions": [("小猫为什么没钓到鱼？", ["它不专心", "河里没鱼", "妈妈钓走了"], 0, "小猫一会儿追蝴蝶一会儿捉蜻蜓，不专心。"),
                   ("这个故事告诉我们？", ["做事要专心", "要追蝴蝶", "鱼不好吃"], 0, "三心二意做不成事。")], "explain": "做事要专心致志。"},
    {"passage": "春风轻轻地吹，吹绿了柳树，吹开了桃花。小鸟在枝头唱着歌。", "point": "阅读理解",
     "questions": [("春风把什么吹绿了？", ["柳树", "桃花", "小鸟"], 0, "春风吹绿了柳树。"),
                   ("这段话写的是哪个季节？", ["春天", "夏天", "秋天"], 0, "春风、柳树、桃花都是春天。")], "explain": "描写春天的景象。"},
    {"passage": "小熊在山坡上种了一棵小树。它每天浇水，小树慢慢长高了。", "point": "阅读理解",
     "questions": [("小熊种了什么？", ["一棵小树", "一朵花", "一棵草"], 0, "小熊种了一棵小树。"),
                   ("小树为什么长高了？", ["小熊每天浇水", "自己长的", "被风吹的"], 0, "小熊每天浇水，小树慢慢长高。")], "explain": "付出劳动才有收获。"},
    {"passage": "晚上，月亮挂在天上，像一只弯弯的小船。星星眨着眼睛，陪着月亮。", "point": "阅读理解",
     "questions": [("月亮像什么？", ["弯弯的小船", "大树", "房子"], 0, "月亮像弯弯的小船。"),
                   ("谁陪着月亮？", ["星星", "太阳", "云"], 0, "星星眨眼睛陪着月亮。")], "explain": "描写夜空的美丽。"},
    {"passage": "一群小蚂蚁发现了一块饼干。它们齐心协力，把饼干搬回了家。", "point": "阅读理解",
     "questions": [("小蚂蚁怎么把饼干搬回家的？", ["齐心协力", "一只蚂蚁扛", "丢掉"], 0, "大家齐心协力搬回家。"),
                   ("这个故事说明？", ["团结力量大", "蚂蚁很小", "饼干好吃"], 0, "大家齐心才能办成事。")], "explain": "团结就是力量。"},
    {"passage": "天空乌云密布，下起了大雨。小青蛙在荷叶上快乐地唱歌。", "point": "阅读理解",
     "questions": [("谁在荷叶上唱歌？", ["小青蛙", "小鸟", "小鱼"], 0, "小青蛙在荷叶上唱歌。"),
                   ("天气怎样？", ["下大雨", "出太阳", "下雪"], 0, "天空乌云密布下大雨。")], "explain": "夏天下雨的景象。"},
    {"passage": "秋天到了，树叶变黄了，一片片落下来。果园里，苹果红了，梨子黄了。", "point": "阅读理解",
     "questions": [("秋天树叶怎样了？", ["变黄落下来", "变绿", "开花"], 0, "秋天树叶变黄落下。"),
                   ("果园里什么红了？", ["苹果", "梨子", "叶子"], 0, "苹果红了，梨子黄了。")], "explain": "描写秋天的丰收。"},
    {"passage": "爷爷养了一只小狗，它天天守在大门口。有陌生人来，小狗就汪汪叫。", "point": "阅读理解",
     "questions": [("小狗天天守在哪里？", ["大门口", "屋顶", "厨房"], 0, "小狗守在大门口。"),
                   ("陌生人来小狗怎样？", ["汪汪叫", "摇尾巴", "睡觉"], 0, "陌生人来小狗汪汪叫。")], "explain": "小狗会看家。"},
    {"passage": "小兔子长着长耳朵，红眼睛，爱吃胡萝卜。它蹦蹦跳跳真可爱。", "point": "阅读理解",
     "questions": [("小兔子爱吃什么？", ["胡萝卜", "肉", "鱼"], 0, "小兔子爱吃胡萝卜。"),
                   ("小兔子长着什么？", ["长耳朵", "长尾巴", "短耳朵"], 0, "小兔子长着长耳朵。")], "explain": "描写小兔子的样子。"},
    {"passage": "冬天，下了一场大雪。小朋友们堆了一个大大的雪人，还给它戴了帽子。", "point": "阅读理解",
     "questions": [("小朋友们堆了什么？", ["雪人", "房子", "雪球"], 0, "小朋友们堆了雪人。"),
                   ("故事发生在什么季节？", ["冬天", "春天", "夏天"], 0, "下大雪是冬天。")], "explain": "冬天的游戏。"},
    {"passage": "小蜜蜂在花丛中飞来飞去，忙着采蜜。它采的蜜又香又甜。", "point": "阅读理解",
     "questions": [("小蜜蜂在做什么？", ["采蜜", "睡觉", "唱歌"], 0, "小蜜蜂忙着采蜜。"),
                   ("蜜蜂采的蜜怎样？", ["又香又甜", "很苦", "很酸"], 0, "蜜又香又甜。")], "explain": "蜜蜂勤劳采蜜。"},
    {"passage": "教室后面有一个图书角，放着许多书。同学们下课后喜欢去那里看书。", "point": "阅读理解",
     "questions": [("图书角在哪里？", ["教室后面", "操场", "食堂"], 0, "图书角在教室后面。"),
                   ("同学们什么时候看书？", ["下课后", "上课时", "睡觉前"], 0, "下课后去看书。")], "explain": "爱看书的同学。"},
    {"passage": "星期一早晨，同学们排好队，参加升旗仪式。望着国旗，大家心里很激动。", "point": "阅读理解",
     "questions": [("升旗仪式在什么时候？", ["星期一早晨", "星期五", "周末"], 0, "星期一早晨升旗。"),
                   ("大家望着什么心里激动？", ["国旗", "黑板", "窗户"], 0, "望着国旗很激动。")], "explain": "庄严的升旗仪式。"},
    {"passage": "春天，小燕子从南方飞回来，在屋檐下筑巢。它们衔来泥和草，忙个不停。", "point": "阅读理解",
     "questions": [("小燕子从哪里飞回来？", ["南方", "北方", "东方"], 0, "小燕子从南方飞回。"),
                   ("燕子用什么筑巢？", ["泥和草", "木头", "石头"], 0, "衔泥和草筑巢。")], "explain": "燕子筑巢准备养育宝宝。"},
    {"passage": "吃饭前，小明认真洗手，把细菌都洗掉。妈妈说，好习惯要天天保持。", "point": "阅读理解",
     "questions": [("小明什么时候洗手？", ["吃饭前", "睡觉前", "放学后"], 0, "吃饭前洗手。"),
                   ("洗手能洗掉什么？", ["细菌", "灰尘玩具", "水"], 0, "洗手洗掉细菌。")], "explain": "饭前洗手讲卫生。"},
    {"passage": "小壁虎的尾巴被蛇咬住了，它挣断尾巴逃走了。过些日子，新尾巴又长出来了。", "point": "阅读理解",
     "questions": [("小壁虎怎么逃走的？", ["挣断尾巴", "跑得快", "飞走"], 0, "挣断尾巴逃走。"),
                   ("它的尾巴后来怎样？", ["又长出来了", "没了", "变短"], 0, "新尾巴又长出来。")], "explain": "壁虎尾巴能再生。"},
    {"passage": "早晨，太阳从东方升起，照亮了大地。傍晚，太阳从西方落下。", "point": "阅读理解",
     "questions": [("太阳从哪边升起？", ["东方", "西方", "南方"], 0, "太阳从东方升起。"),
                   ("太阳从哪边落下？", ["西方", "东方", "北方"], 0, "太阳从西方落下。")], "explain": "太阳东升西落。"},
    {"passage": "小松鼠有一条大尾巴，秋天它收集松果，藏在地洞里准备过冬。", "point": "阅读理解",
     "questions": [("小松鼠收集什么过冬？", ["松果", "鱼", "花"], 0, "收集松果过冬。"),
                   ("小松鼠的尾巴怎样？", ["很大", "很小", "没有"], 0, "有一条大尾巴。")], "explain": "松鼠囤粮过冬。"},
    {"passage": "大雨过后，天空中出现了一道彩虹，红橙黄绿青蓝紫，真漂亮！", "point": "阅读理解",
     "questions": [("彩虹出现在什么时候？", ["大雨过后", "下雪时", "刮风时"], 0, "大雨过后出彩虹。"),
                   ("彩虹有几种颜色？", ["七种", "三种", "一种"], 0, "红橙黄绿青蓝紫七色。")], "explain": "彩虹有七种颜色。"},
    {"passage": "乌鸦口渴了，看见瓶子里有水，但喝不着。它往瓶里丢石子，水面升高，就喝到了。", "point": "阅读理解",
     "questions": [("乌鸦怎么喝到水？", ["丢石子让水升高", "打破瓶子", "等下雨"], 0, "丢石子水面升高。"),
                   ("这个故事说明乌鸦？", ["聪明", "懒惰", "粗心"], 0, "乌鸦想办法喝到水，很聪明。")], "explain": "遇事要动脑筋。"},
    {"passage": "六一儿童节到了，校园里挂满了彩旗。同学们表演节目，脸上挂着笑容。", "point": "阅读理解",
     "questions": [("故事写的是哪个节日？", ["六一儿童节", "春节", "中秋节"], 0, "六一儿童节。"),
                   ("同学们脸上有什么？", ["笑容", "眼泪", "泥土"], 0, "脸上挂着笑容。")], "explain": "快乐的儿童节。"},
    {"passage": "小青蛙住在池塘里，白天睡觉，晚上捉害虫。它是庄稼的好朋友。", "point": "阅读理解",
     "questions": [("小青蛙什么时候捉害虫？", ["晚上", "早上", "中午"], 0, "晚上捉害虫。"),
                   ("小青蛙是庄稼的？", ["好朋友", "敌人", "玩具"], 0, "是庄稼的好朋友。")], "explain": "青蛙保护庄稼。"},
    {"passage": "山坡上有一座大风车，风一吹，叶片就转起来，带动机器磨面粉。", "point": "阅读理解",
     "questions": [("什么让风车转起来？", ["风", "太阳", "水"], 0, "风一吹叶片转。"),
                   ("风车能做什么？", ["磨面粉", "发电唱歌", "种地"], 0, "带动机器磨面粉。")], "explain": "风车利用风力。"},
    {"passage": "小蜗牛背着重重的壳，爬得很慢很慢。它不怕累，一步一步向前走。", "point": "阅读理解",
     "questions": [("小蜗牛爬得怎样？", ["很慢", "很快", "会飞"], 0, "爬得很慢。"),
                   ("小蜗牛身上有什么？", ["重重的壳", "翅膀", "长腿"], 0, "背着重重壳。")], "explain": "蜗牛慢但坚持。"},
    {"passage": "图书馆里安安静静，大家都在认真读书。小明也挑了一本故事书看了起来。", "point": "阅读理解",
     "questions": [("图书馆里怎样？", ["安安静静", "吵吵闹闹", "很热闹"], 0, "安安静静。"),
                   ("小明看了什么书？", ["故事书", "课本", "漫画"], 0, "挑了一本故事书。")], "explain": "图书馆要安静。"},
    {"passage": "放学路上，小红看见老奶奶提着菜走不动。她连忙上前帮忙，奶奶笑了。", "point": "阅读理解",
     "questions": [("小红帮助了谁？", ["老奶奶", "老师", "同学"], 0, "帮助老奶奶。"),
                   ("小红是个怎样的孩子？", ["乐于助人", "调皮", "冷漠"], 0, "乐于助人。")], "explain": "助人为乐好品德。"},
    {"passage": "山里有一条小溪，溪水清清的，唱着歌流向远方。小鱼在小溪里快活地游。", "point": "阅读理解",
     "questions": [("小溪的水怎样？", ["清清的", "浑的", "干的"], 0, "溪水清清。"),
                   ("谁在小溪里游？", ["小鱼", "小鸟", "小羊"], 0, "小鱼快活地游。")], "explain": "清澈的小溪。"},
    {"passage": "春天，乐乐种下向日葵的种子。夏天，向日葵开了，金黄金黄的大花盘朝着太阳。", "point": "阅读理解",
     "questions": [("向日葵的花盘朝着哪里？", ["太阳", "月亮", "地面"], 0, "花盘朝太阳。"),
                   ("向日葵什么时候开花？", ["夏天", "冬天", "秋天"], 0, "夏天开花。")], "explain": "向日葵向阳生长。"},
    {"passage": "小猴看见河对岸有桃树，可没有桥。它动脑筋，找来木头搭成小桥，过了河。", "point": "阅读理解",
     "questions": [("小猴怎么过的河？", ["搭木头小桥", "游过去", "飞过去"], 0, "找木头搭桥。"),
                   ("小猴是个怎样的孩子？", ["爱动脑筋", "偷懒", "胆小"], 0, "动脑筋想办法。")], "explain": "遇事要开动脑筋。"},
    {"passage": "夏天的夜晚，满天都是星星，像撒在黑布上的钻石。小明数着星星，渐渐睡着了。", "point": "阅读理解",
     "questions": [("星星像什么？", ["撒在黑布上的钻石", "太阳", "雪花"], 0, "像钻石。"),
                   ("故事发生在什么夜晚？", ["夏天夜晚", "冬天白天", "春天早晨"], 0, "夏天夜晚。")], "explain": "夏夜星空真美。"},
    {"passage": "大熊猫爱吃竹子，它抱着竹竿慢慢地啃。吃饱了，就躺在地上呼呼睡大觉。", "point": "阅读理解",
     "questions": [("大熊猫爱吃什么？", ["竹子", "肉", "鱼"], 0, "大熊猫爱吃竹子。"),
                   ("大熊猫吃饱了做什么？", ["睡大觉", "跑步", "唱歌"], 0, "躺在地上睡觉。")], "explain": "可爱的大熊猫。"},
    {"passage": "蚕宝宝吃了桑叶，一天天长大，后来吐丝结茧，变成了飞蛾。", "point": "阅读理解",
     "questions": [("蚕宝宝吃什么长大？", ["桑叶", "竹叶", "草"], 0, "蚕吃桑叶长大。"),
                   ("蚕后来变成了什么？", ["飞蛾", "蝴蝶", "蜜蜂"], 0, "吐丝结茧变成飞蛾。")], "explain": "蚕的生长变化。"},
    {"passage": "周末，爸爸带我去公园。我们划船、喂鸽子，还看了美丽的荷花，真开心！", "point": "阅读理解",
     "questions": [("谁带我去公园？", ["爸爸", "妈妈", "老师"], 0, "爸爸带我去公园。"),
                   ("他们在公园做了什么？", ["划船喂鸽子看荷花", "写作业", "睡觉"], 0, "划船、喂鸽子、看荷花。")], "explain": "快乐的周末。"},
    {"passage": "秋天，大雁排成“人”字往南飞。它们要飞到温暖的南方去过冬。", "point": "阅读理解",
     "questions": [("大雁往哪个方向飞？", ["南方", "北方", "东方"], 0, "大雁往南飞。"),
                   ("大雁为什么往南飞？", ["去过冬", "去玩", "迷路了"], 0, "飞到温暖的南方过冬。")],     "explain": "大雁南飞过冬。"},
]
STROKE_CHARS = {
    "一": ["M40 110 H160"],
    "二": ["M45 75 H155", "M55 130 H145"],
    "三": ["M45 55 H155", "M55 100 H145", "M40 145 H160"],
    "十": ["M100 35 V165", "M40 100 H160"],
    "八": ["M70 45 L55 160", "M130 45 L145 160"],
    "人": ["M100 40 L70 125", "M85 95 L160 165"],
    "大": ["M100 35 V110", "M100 70 L55 160", "M100 70 L150 160"],
    "木": ["M100 35 V170", "M40 95 H160", "M100 95 L60 165", "M100 95 L140 165"],
    "水": ["M100 30 V100", "M100 70 C75 90 60 130 50 170", "M100 75 C125 95 140 130 150 170", "M60 110 L45 140", "M140 110 L155 140"],
    "火": ["M100 50 L100 90", "M100 80 C82 100 72 125 78 165", "M100 80 C118 100 128 125 122 165", "M100 112 L62 150", "M100 112 L138 150"],
    "中": ["M60 45 H140", "M100 35 V165", "M55 115 H145"],
    "山": ["M45 160 V70", "M45 70 L100 40 L155 70", "M155 160 V70"],
    "口": ["M62 62 H138 V150 H62 Z"],
    "月": ["M82 42 C62 52 62 92 78 112 L78 162 H132 V46 Z", "M82 76 H126", "M82 106 H126", "M82 136 H126"],
    "日": ["M70 45 H130 V155 H70 Z", "M70 100 H130"],
}



def shuffle(a):
    random.shuffle(a)
    return a


def c_item(grade, topic, i, point, q, options, ans_idx, explain, figure=None, audio=None, timer=None):
    it = {"id": "%s_%s_c%02d" % (grade, topic, i), "type": "choose", "grade": grade,
          "subject": "ch", "topic": topic, "point": point, "question": q,
          "options": options, "answer": ans_idx, "explain": explain}
    if figure:
        it["figure"] = figure
    if audio:
        it["audio"] = audio
    if timer:
        it["timer"] = timer
    return it


def f_item(grade, topic, i, point, q, answer, accept, explain, figure=None, audio=None):
    it = {"id": "%s_%s_f%02d" % (grade, topic, i), "type": "fill", "grade": grade,
          "subject": "ch", "topic": topic, "point": point, "question": q,
          "answer": answer, "accept": accept, "explain": explain}
    if figure:
        it["figure"] = figure
    if audio:
        it["audio"] = audio
    return it


def m_item(grade, topic, i, point, q, pairs, explain, audio=None):
    it = {"id": "%s_%s_m%02d" % (grade, topic, i), "type": "match", "grade": grade,
          "subject": "ch", "topic": topic, "point": point, "question": q,
          "pairs": pairs, "explain": explain}
    if audio:
        it["audio"] = audio
    return it


def r_item(grade, topic, i, point, passage, questions, explain, audio=None):
    it = {"id": "%s_%s_r%02d" % (grade, topic, i), "type": "read", "grade": grade,
          "subject": "ch", "topic": topic, "point": point, "question": passage,
          "passage": passage, "questions": questions, "explain": explain}
    if audio:
        it["audio"] = audio
    return it


def s_item(grade, topic, i, point, q, char, view_box, paths, explain):
    return {"id": "%s_%s_s%02d" % (grade, topic, i), "type": "stroke", "grade": grade,
            "subject": "ch", "topic": topic, "point": point, "question": q,
            "answer": char, "accept": [char], "explain": explain,
            "stroke": {"char": char, "viewBox": view_box, "paths": paths}}


# ============================ 拼音 ============================
def gen_pinyin(grade, n):
    out = []
    for i in range(1, n + 1):
        k = i % 6
        if k == 0:
            correct = random.choice(SHENGMU)
            pool = [x for x in (SHENGMU + YUNMU) if x != correct]
            random.shuffle(pool)
            opts = [correct] + pool[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "pinyin", i, "声母", "下面哪个是声母？", opts, opts.index(correct), "“%s”是声母。" % correct, audio=correct))
        elif k == 1:
            correct = random.choice(YUNMU)
            pool = [x for x in (SHENGMU + YUNMU) if x != correct]
            random.shuffle(pool)
            opts = [correct] + pool[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "pinyin", i, "韵母", "下面哪个是韵母？", opts, opts.index(correct), "“%s”是韵母。" % correct, audio=correct))
        elif k == 2:
            correct = random.choice(ZHENGTI)
            pool = [x for x in (SHENGMU + YUNMU + ZHENGTI) if x != correct]
            random.shuffle(pool)
            opts = [correct] + pool[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "pinyin", i, "整体认读", "下面哪个是整体认读音节？", opts, opts.index(correct), "“%s”是整体认读音节。" % correct, audio=correct))
        elif k == 3:
            py, hz = random.choice(list(PINYIN_HANZI.items()))
            out.append(f_item(grade, "pinyin", i, "看拼音写汉字", "%s → 写出汉字" % py, hz, [hz], "%s 读作「%s」。" % (py, hz), audio=py))
        elif k == 4:
            hz, py = random.choice(list(HANZI_PINYIN.items()))
            others = [v for v in HANZI_PINYIN.values() if v != py]
            random.shuffle(others)
            opts = [py] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "pinyin", i, "选正确读音", "“%s”的正确读音是？" % hz, opts, opts.index(py), "“%s”读 %s。" % (hz, py), audio=hz))
        else:
            items = [("b", "声母"), ("a", "韵母"), ("zhi", "整体认读"), ("m", "声母")]
            pairs = [{"left": l, "right": r, "audio": l, "leftEmoji": random.choice(["🔤", "🔡", "🔠", "📝"])} for l, r in items]
            ex = "；".join("%s是%s" % (l, r) for l, r in items) + "。"
            out.append(m_item(grade, "pinyin", i, "拼音归类", "把拼音和它们的种类连起来", pairs, ex))
    return out


# ============================ 识字 ============================
def gen_shizi(grade, n):
    out = []
    stroke_n = 2 if (grade in PRIMARY_GRADES and n >= 2) else 0
    choose_n = n - stroke_n
    chars = list(HANZI_STROKES.keys())
    for j in range(choose_n):
        k = j % 4
        if k == 0:
            ch = random.choice(chars)
            ans = HANZI_STROKES[ch]
            wrongs = [x for x in set(HANZI_STROKES.values()) if x != ans]
            random.shuffle(wrongs)
            opts = [ans] + wrongs[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "shizi", len(out) + 1, "笔画数", "“%s”字有几画？" % ch, [str(o) for o in opts], opts.index(ans), "“%s”有%d画。" % (ch, ans), audio=ch))
        elif k == 1:
            ch = random.choice(list(HANZI_BUSHOU.keys()))
            ans = HANZI_BUSHOU[ch]
            wrongs = [v for v in set(HANZI_BUSHOU.values()) if v != ans]
            random.shuffle(wrongs)
            opts = [ans] + wrongs[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "shizi", len(out) + 1, "偏旁部首", "“%s”的部首是？" % ch, opts, opts.index(ans), "“%s”的部首是“%s”。" % (ch, ans), audio=ch))
        elif k == 2:
            grp = random.choice(CONFUSE)
            ch = grp[0]
            others = [g[1] for g in CONFUSE if g != grp]
            random.shuffle(others)
            opts = [grp[1]] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "shizi", len(out) + 1, "形近字", "和“%s”字形最相近的是哪个？" % ch, opts, opts.index(grp[1]), "“%s”和“%s”是形近字。" % (ch, grp[1]), audio=ch))
        else:
            word, corr, wrong = random.choice(DUOYIN)
            more = [v for v in ([x[1] for x in DUOYIN] + [x[2] for x in DUOYIN]) if v not in (corr, wrong)]
            random.shuffle(more)
            opts = [corr, wrong] + more[:2]
            random.shuffle(opts)
            out.append(c_item(grade, "shizi", len(out) + 1, "多音字", "“%s”中加点字的读音是？" % word, opts, opts.index(corr), "“%s”读 %s。" % (word, corr), audio=word))
    sc = list(STROKE_CHARS.keys())
    for s in range(stroke_n):
        ch = sc[s % len(sc)]
        d = STROKE_CHARS[ch]
        out.append(s_item(grade, "shizi", len(out) + 1, "笔顺", "看笔顺，写出这个字：%s" % ch, ch, "0 0 200 200", d, "“%s”一共%d画，跟着笔顺写一写。" % (ch, len(d))))
    return out


# ============================ 词语 ============================
def gen_ciyu(grade, n):
    out = []
    for j in range(n):
        k = j % 5
        if k == 0:
            a, b = random.choice(NEAR)
            wrongs = [y for x, y in NEAR if y != b] + [x for x, y in NEAR if x != a]
            wrongs = [w for w in wrongs if w != b]
            random.shuffle(wrongs)
            opts = [b] + wrongs[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "ciyu", len(out) + 1, "近义词", "“%s”的近义词是？" % a, opts, opts.index(b), "“%s”和“%s”意思相近。" % (a, b), audio=a))
        elif k == 1:
            a, b = random.choice(FAR)
            wrongs = [y for x, y in FAR if x != a] + [x for x, y in FAR if y != b]
            wrongs = [w for w in wrongs if w != b]
            random.shuffle(wrongs)
            opts = [b] + wrongs[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "ciyu", len(out) + 1, "反义词", "“%s”的反义词是？" % a, opts, opts.index(b), "“%s”和“%s”意思相反。" % (a, b), audio=a))
        elif k == 2:
            miss, word, q = random.choice(IDIOM_BLANKS)
            out.append(f_item(grade, "ciyu", len(out) + 1, "成语填空", q, miss, [miss], "完整成语是「%s」。" % word, audio=word))
        elif k == 3:
            ch = random.choice(list(ZUCI.keys()))
            words = ZUCI[ch]
            out.append(f_item(grade, "ciyu", len(out) + 1, "组词", "用“%s”组一个词" % ch, words[0], words, "可以组：%s。" % ("、".join(words)), audio=ch))
        else:
            sent, corr, wrong = random.choice(XUANCI)
            more = [w for s, c, w in XUANCI if w != wrong and w != corr]
            random.shuffle(more)
            opts = [corr, wrong] + more[:2]
            random.shuffle(opts)
            out.append(c_item(grade, "ciyu", len(out) + 1, "选词填空", sent, opts, opts.index(corr), "这里应选“%s”。" % corr, audio=corr))
    return out


# ============================ 古诗文（小学） ============================
def gen_gushi_elementary(grade, n, poems):
    out = []
    for j in range(n):
        k = j % 5
        po = random.choice(poems)
        if k in (0, 1):
            line = random.choice(po["lines"])
            chars = list(line)
            pos = j % len(chars)
            miss = chars[pos]
            blanked = line[:pos] + "__" + line[pos + 1:]
            out.append(f_item(grade, "gushi", len(out) + 1, "补全诗句", "补全诗句：%s" % blanked, miss, [miss], "原句是：「%s」（出自《%s》）。" % (line, po["title"]), audio=line))
        elif k == 2:
            idx = random.randint(0, len(po["lines"]) - 2)
            out.append(f_item(grade, "gushi", len(out) + 1, "默写", "《%s》中，“%s”的下一句是？" % (po["title"], po["lines"][idx]), po["lines"][idx + 1], [po["lines"][idx + 1]], "下一句是：「%s」。" % po["lines"][idx + 1], audio=po["lines"][idx]))
        elif k == 3:
            others = [p["author"] for p in poems if p["author"] != po["author"]]
            random.shuffle(others)
            opts = [po["author"]] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "gushi", len(out) + 1, "作者", "《%s》的作者是？" % po["title"], opts, opts.index(po["author"]), "《%s》的作者是%s（%s）。" % (po["title"], po["author"], po["dynasty"])))
        else:
            others = [p["dynasty"] for p in poems if p["dynasty"] != po["dynasty"]]
            random.shuffle(others)
            opts = [po["dynasty"]] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "gushi", len(out) + 1, "朝代", "《%s》是哪个朝代的作品？" % po["title"], opts, opts.index(po["dynasty"]), "《%s》是%s的作品。" % (po["title"], po["dynasty"]), audio=po["title"]))
    return out


# ============================ 古诗文（初中：含文言文阅读） ============================
def build_read_item(grade, idx, title, passage, questions, explain):
    qobjs = [{"question": q[0], "options": q[1], "answer": q[2], "explain": q[3]} for q in questions]
    return r_item(grade, "gushi", idx, "文言文", passage, qobjs, explain, audio=title)


def gen_gushi_middle(grade, n, read_pool, poem_pool):
    out = list(read_pool)
    rest_n = n - len(read_pool)
    for j in range(rest_n):
        k = j % 3
        po = random.choice(poem_pool)
        if k in (0, 1):
            line = random.choice(po["lines"])
            chars = list(line)
            pos = j % len(chars)
            miss = chars[pos]
            blanked = line[:pos] + "__" + line[pos + 1:]
            out.append(f_item(grade, "gushi", len(out) + 1, "古诗补全", "补全诗句：%s" % blanked, miss, [miss], "出自《%s》：「%s」。" % (po["title"], line), audio=line))
        elif k == 2:
            others = [p["author"] for p in poem_pool if p["author"] != po["author"]]
            random.shuffle(others)
            opts = [po["author"]] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "gushi", len(out) + 1, "作者", "《%s》的作者是？" % po["title"], opts, opts.index(po["author"]), "《%s》的作者是%s（%s）。" % (po["title"], po["author"], po["dynasty"])))
        else:
            others = [p["dynasty"] for p in poem_pool if p["dynasty"] != po["dynasty"]]
            random.shuffle(others)
            opts = [po["dynasty"]] + others[:3]
            random.shuffle(opts)
            out.append(c_item(grade, "gushi", len(out) + 1, "朝代", "《%s》是哪个朝代的？" % po["title"], opts, opts.index(po["dynasty"]), "《%s》是%s的作品。" % (po["title"], po["dynasty"]), audio=po["title"]))
    return out


# ============================ 阅读 ============================
def gen_yuedu(grade, passages):
    out = []
    for i, p in enumerate(passages):
        qobjs = [{"question": q[0], "options": q[1], "answer": q[2], "explain": q[3]} for q in p["questions"]]
        out.append(r_item(grade, "yuedu", i + 1, p["point"], p["passage"], qobjs, p.get("explain", "")))
    return out


# ============================ 关卡配置（27 关） ============================
def gen_challenge():
    levels = []
    titles_primary = {
        "p1": ["拼音小状元", "识字小能手", "词语古诗乐园"],
        "p2": ["拼音闯关", "识字闯关", "词语古诗闯关"],
        "p3": ["拼音进阶", "字词通关", "诗文阅读"],
        "p4": ["拼音高手", "字词高手", "诗文阅读"],
        "p5": ["识字高手", "词语古诗", "阅读挑战"],
        "p6": ["识字达人", "词语古诗", "阅读达人"],
    }
    topics_primary = {
        "p1": [["pinyin"], ["shizi"], ["ciyu", "gushi"]],
        "p2": [["pinyin"], ["shizi"], ["ciyu", "gushi"]],
        "p3": [["pinyin"], ["shizi", "ciyu"], ["gushi", "yuedu"]],
        "p4": [["pinyin"], ["shizi", "ciyu"], ["gushi", "yuedu"]],
        "p5": [["shizi"], ["ciyu", "gushi"], ["yuedu"]],
        "p6": [["shizi"], ["ciyu", "gushi"], ["yuedu"]],
    }
    titles_middle = {
        "m7": ["初中字词", "文言文入门", "初中阅读"],
        "m8": ["初中字词", "古文进阶", "阅读进阶"],
        "m9": ["中考字词", "古文冲刺", "阅读冲刺"],
    }
    topics_middle = {
        "m7": [["ciyu", "gushi"], ["gushi"], ["yuedu"]],
        "m8": [["ciyu", "gushi"], ["gushi"], ["yuedu"]],
        "m9": [["ciyu", "gushi"], ["gushi"], ["yuedu"]],
    }
    cid = 0
    for g in ["p1", "p2", "p3", "p4", "p5", "p6"]:
        for li, (title, topics) in enumerate(zip(titles_primary[g], topics_primary[g]), start=1):
            cid += 1
            levels.append({"id": "ch-c%d" % cid, "grade": g, "level": li, "title": title,
                           "topics": topics, "types": ["choose", "fill", "match", "read", "stroke"],
                           "count": 8, "starRule": {"three": 1.0, "two": 0.7, "one": 0.5}})
    for g in ["m7", "m8", "m9"]:
        for li, (title, topics) in enumerate(zip(titles_middle[g], topics_middle[g]), start=1):
            cid += 1
            levels.append({"id": "ch-c%d" % cid, "grade": g, "level": li, "title": title,
                           "topics": topics, "types": ["choose", "fill", "match", "read"],
                           "count": 10, "starRule": {"three": 1.0, "two": 0.7, "one": 0.5}})
    return {"levels": levels}


# ============================ 同年级同知识点去重 ============================
def dedup_items(items):
    seen = set()
    out = []
    for it in items:
        sig = (
            it.get("type"),
            it.get("question"),
            json.dumps(it.get("options", []), ensure_ascii=False, sort_keys=True),
            it.get("answer"),
            it.get("figure"),
            json.dumps(it.get("pairs", []), ensure_ascii=False, sort_keys=True),
        )
        if sig in seen:
            continue
        seen.add(sig)
        out.append(it)
    return out


# ============================ 主流程 ============================
def write_json(path, obj):
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=2)
        fh.write("\n")


def main():
    total = 0
    GRADE_PLAN = {
        "p1": {"pinyin": 18, "shizi": 12, "ciyu": 8, "gushi": 12},
        "p2": {"pinyin": 18, "shizi": 12, "ciyu": 8, "gushi": 12},
        "p3": {"pinyin": 14, "shizi": 12, "ciyu": 10, "gushi": 12, "yuedu": 3},
        "p4": {"pinyin": 12, "shizi": 12, "ciyu": 10, "gushi": 12, "yuedu": 3},
        "p5": {"pinyin": 4, "shizi": 11, "ciyu": 12, "gushi": 11, "yuedu": 5},
        "p6": {"pinyin": 4, "shizi": 11, "ciyu": 12, "gushi": 11, "yuedu": 5},
        "m7": {"ciyu": 10, "gushi": 10, "yuedu": 4},
        "m8": {"ciyu": 10, "gushi": 10, "yuedu": 5},
        "m9": {"ciyu": 10, "gushi": 10, "yuedu": 5},
    }
    yuedu_counts = {"p3": 3, "p4": 3, "p5": 5, "p6": 5, "m7": 4, "m8": 5, "m9": 5}
    wenyan_by_grade = {"m7": WENYAN[0:3], "m8": WENYAN[3:6], "m9": WENYAN[6:10]}
    yp = 0
    for g, topics in GRADE_PLAN.items():
        bank_topics = {}
        for t, cnt in topics.items():
            if t == "pinyin":
                items = dedup_items(gen_pinyin(g, cnt))
            elif t == "shizi":
                items = dedup_items(gen_shizi(g, cnt))
            elif t == "ciyu":
                items = dedup_items(gen_ciyu(g, cnt))
            elif t == "gushi":
                if g in PRIMARY_GRADES:
                    items = dedup_items(gen_gushi_elementary(g, cnt, POEMS))
                else:
                    read_items = [build_read_item(g, i + 1, w["title"], w["passage"], w["questions"], w.get("explain", "")) for i, w in enumerate(wenyan_by_grade[g])]
                    items = dedup_items(gen_gushi_middle(g, cnt, read_items, MIDDLE_POEMS))
            elif t == "yuedu":
                sl = YUEDU_PASSAGES[yp:yp + yuedu_counts[g]]
                yp += yuedu_counts[g]
                items = dedup_items(gen_yuedu(g, sl))
            bank_topics[t] = items
            total += len(items)
        write_json(os.path.join(CH_DIR, "%s.json" % g), {"grade": g, "subject": "ch", "topics": bank_topics})
    write_json(os.path.join(WEB_ROOT, "data", "ch_challenge.json"), gen_challenge())
    print("[gen-ch] 已生成 %d 道语文题（9 个年级文件）+ 27 关配置" % total)


if __name__ == "__main__":
    main()
