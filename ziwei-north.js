/**
 * ============================================================================
 * 序・北派紫微斗數排盤與飛星四化／自化公式引擎
 * ============================================================================
 * 遵循台灣北派（飛星四化／欽天四化）核心法則：
 *   1. 以農曆生年正月初一換年干支（與八字立春換年區隔，公式中明確標示）
 *   2. 完整安星：14 主星 ＋ 左輔／右弼／文昌／文曲（18 飛星骨幹）＋ 祿存／羊陀／魁鉞
 *   3. 支援三套十干四化口訣（預設：台灣北派／欽天四化「庚：陽武陰同」）
 *   4. 標示「來因宮」、生年四化（祿權科忌）、離心自化（↑）、向心自化（↓）
 *   5. 點擊任一宮位即時飛星四化（祿權科忌落宮＋忌沖對宮），並含大限／流年三層四化與完整安星公式
 */
(function (global) {
  "use strict";

  const Cal = global.XuCalendar;

  const PALACE_NAMES = [
    "命宮", "兄弟", "夫妻", "子女", "財帛", "疾厄",
    "遷移", "交友", "官祿", "田宅", "福德", "父母"
  ];

  // 4×4 傳統紫微方形盤面對應的地支位置（-1 代表中央中宮 2×2）
  // 頂排：巳(5) 午(6) 未(7) 申(8)
  // 次排：辰(4) [中]  [中]  酉(9)
  // 三排：卯(3) [中]  [中]  戌(10)
  // 底排：寅(2) 丑(1) 子(0) 亥(11)
  const GRID_BRANCH_ORDER = [
    5,  6,  7,  8,
    4, -1, -1,  9,
    3, -1, -1, 10,
    2,  1,  0, 11
  ];

  const SIHUA_TYPES = ["祿", "權", "科", "忌"];

  // 三套十干四化口訣（index 0=甲..9=癸，各對應 [祿, 權, 科, 忌]）
  const SIHUA_VARIANTS = {
    qintian: {
      id: "qintian",
      name: "北派／欽天標準（庚：陽武陰同）",
      table: [
        ["廉貞", "破軍", "武曲", "太陽"], // 甲
        ["天機", "天梁", "紫微", "太陰"], // 乙
        ["天同", "天機", "文昌", "廉貞"], // 丙
        ["太陰", "天同", "天機", "巨門"], // 丁
        ["貪狼", "太陰", "右弼", "天機"], // 戊
        ["武曲", "貪狼", "天梁", "文曲"], // 己
        ["太陽", "武曲", "太陰", "天同"], // 庚
        ["巨門", "太陽", "文曲", "文昌"], // 辛
        ["天梁", "紫微", "左輔", "武曲"], // 壬
        ["破軍", "巨門", "太陰", "貪狼"]  // 癸
      ]
    },
    tianfu: {
      id: "tianfu",
      name: "庚干天府科版（庚：陽武府同）",
      table: [
        ["廉貞", "破軍", "武曲", "太陽"],
        ["天機", "天梁", "紫微", "太陰"],
        ["天同", "天機", "文昌", "廉貞"],
        ["太陰", "天同", "天機", "巨門"],
        ["貪狼", "太陰", "右弼", "天機"],
        ["武曲", "貪狼", "天梁", "文曲"],
        ["太陽", "武曲", "天府", "天同"],
        ["巨門", "太陽", "文曲", "文昌"],
        ["天梁", "紫微", "左輔", "武曲"],
        ["破軍", "巨門", "太陰", "貪狼"]
      ]
    },
    classic: {
      id: "classic",
      name: "古本全書版（庚：陽武同相）",
      table: [
        ["廉貞", "破軍", "武曲", "太陽"],
        ["天機", "天梁", "紫微", "太陰"],
        ["天同", "天機", "文昌", "廉貞"],
        ["太陰", "天同", "天機", "巨門"],
        ["貪狼", "太陰", "太陽", "天機"],
        ["武曲", "貪狼", "天梁", "文曲"],
        ["太陽", "武曲", "天同", "天相"],
        ["巨門", "太陽", "文曲", "文昌"],
        ["天梁", "紫微", "天府", "武曲"],
        ["破軍", "巨門", "太陰", "貪狼"]
      ]
    }
  };

  // 祿存、天魁、天鉞（依生年天干 0..9）
  const LUCUN_BRANCH = [2, 3, 5, 6, 5, 6, 8, 9, 11, 0];
  const KUI_BRANCH   = [1, 0, 11, 11, 1, 0, 1, 6, 3, 3];
  const YUE_BRANCH   = [7, 8, 9, 9, 7, 8, 7, 2, 5, 5];

  function getSiHuaForStem(stemIdx, variantId) {
    const v = SIHUA_VARIANTS[variantId] || SIHUA_VARIANTS.qintian;
    const arr = v.table[((stemIdx % 10) + 10) % 10];
    return SIHUA_TYPES.map((type, i) => ({
      type,
      star: arr[i]
    }));
  }

  // 安紫微星精準公式（回傳地支索引與詳細算式）
  function calcZiWeiPosition(lunarDay, bureauNum) {
    const q = Math.ceil(lunarDay / bureauNum);
    const rem = q * bureauNum - lunarDay;
    const isEven = rem % 2 === 0;
    const baseFromYin = (2 + (q - 1)) % 12;
    const pos = isEven
      ? (baseFromYin + rem) % 12
      : (baseFromYin - rem + 24) % 12;

    const formula =
      rem === 0
        ? `農曆 ${lunarDay} 日 ÷ ${bureauNum} ＝ 商 ${q}（整除無餘），從寅宮起 1 順數 ${q} 步 → 紫微在「${Cal.BRANCHES[pos]}宮」`
        : `農曆 ${lunarDay} 日補 ${rem}（${isEven ? "偶數順進" : "奇數逆退"}）使 (${lunarDay}+${rem}) ÷ ${bureauNum} ＝ 商 ${q}，寅起順數 ${q} 步至${Cal.BRANCHES[baseFromYin]}再${isEven ? "順" : "逆"}數 ${rem} 步 → 紫微在「${Cal.BRANCHES[pos]}宮」`;

    return { pos, q, rem, isEven, formula };
  }

  // 計算任一宮位的宮干飛星四化
  function computePalaceFlying(palaces, fromBranchIdx, variantId) {
    const src = palaces[fromBranchIdx];
    if (!src) return null;
    const sihuaList = getSiHuaForStem(src.stemIdx, variantId);
    const oppOfSrc = (fromBranchIdx + 6) % 12;

    const flights = sihuaList.map(item => {
      const targetPalace = palaces.find(p =>
        p.majorStars.some(s => s.name === item.star) ||
        p.assistStars.some(s => s.name === item.star)
      );
      if (!targetPalace) {
        return {
          type: item.type,
          star: item.star,
          targetBranchIdx: -1,
          targetPalaceName: "—",
          relation: "未落盤",
          clashPalaceName: null
        };
      }
      const targetBranchIdx = targetPalace.branchIdx;
      const oppTargetIdx = (targetBranchIdx + 6) % 12;
      const oppTargetPalace = palaces[oppTargetIdx];

      let relation = "飛入他宮";
      if (targetBranchIdx === fromBranchIdx) {
        relation = "離心自化（↑本宮）";
      } else if (targetBranchIdx === oppOfSrc) {
        relation = "向心自化（↓入對宮）";
      }

      return {
        type: item.type,
        star: item.star,
        targetBranchIdx,
        targetBranch: targetPalace.branch,
        targetPalaceName: targetPalace.name,
        oppositeBranchIdx: oppTargetIdx,
        oppositePalaceName: oppTargetPalace ? oppTargetPalace.name : "",
        relation,
        clashPalaceName: item.type === "忌" ? (oppTargetPalace ? oppTargetPalace.name : "") : null
      };
    });

    return {
      fromBranchIdx,
      fromStem: src.stem,
      fromBranch: src.branch,
      fromPalaceName: src.name,
      flights
    };
  }

  // =========================================================================
  // 主入口：建立完整北派紫微斗數命盤
  // =========================================================================
  function analyzeZiWei(options) {
    const {
      solarYear,
      solarMonth,
      solarDay,
      hourCode,
      gender,
      baseRocYear,
      variantId = "qintian",
      leapRule = "split", // split(中分法) | current(作本月) | next(作下月)
      selectedFlyBranch = null // null 時預設以命宮發射飛星
    } = options;

    const hasHour = hourCode !== "" && hourCode !== null && hourCode !== undefined;
    const hourOpt = hasHour ? Cal.HOUR_OPTIONS.find(h => h.code === String(hourCode)) : null;
    const isLateZi = Boolean(hourOpt && hourOpt.isLateZi);

    // 晚子時（23:00–23:59）依台灣紫微慣例換次日農曆起盤
    let effSolarY = solarYear;
    let effSolarM = solarMonth;
    let effSolarD = solarDay;
    if (isLateZi) {
      const nextG = Cal.jdnToGregorian(Cal.gregorianToJDN(solarYear, solarMonth, solarDay) + 1);
      effSolarY = nextG.year;
      effSolarM = nextG.month;
      effSolarD = nextG.day;
    }

    const lunar = Cal.solarToLunar(effSolarY, effSolarM, effSolarD);
    if (!lunar.valid) {
      return { valid: false, error: lunar.error };
    }

    // 閏月有效月份換算
    let effLunarYear = lunar.lunarYear;
    let effMonth = lunar.lunarMonth;
    let effDay = lunar.lunarDay;
    let leapNote = "非閏月，直接取農曆月日";
    if (lunar.isLeap) {
      if (leapRule === "current") {
        leapNote = `生於閏${Cal.LUNAR_MONTH_NAMES[lunar.lunarMonth]}，依「作本月」規則取 ${effMonth} 月`;
      } else if (leapRule === "next") {
        effMonth = lunar.lunarMonth + 1;
        if (effMonth > 12) { effMonth = 1; effLunarYear += 1; }
        leapNote = `生於閏${Cal.LUNAR_MONTH_NAMES[lunar.lunarMonth]}，依「作下月」規則進位作 ${effMonth} 月`;
      } else {
        if (lunar.lunarDay >= 16) {
          effMonth = lunar.lunarMonth + 1;
          if (effMonth > 12) { effMonth = 1; effLunarYear += 1; }
          leapNote = `生於閏${Cal.LUNAR_MONTH_NAMES[lunar.lunarMonth]}${lunar.lunarDayText}（≥十六日），依北派中分法作下月（${effMonth}月）`;
        } else {
          leapNote = `生於閏${Cal.LUNAR_MONTH_NAMES[lunar.lunarMonth]}${lunar.lunarDayText}（≤十五日），依北派中分法作本月（${effMonth}月）`;
        }
      }
    }

    const yearStemIdx = lunar.yearStemIdx;
    const yearBranchIdx = lunar.yearBranchIdx;
    const yearSiHua = getSiHuaForStem(yearStemIdx, variantId);
    const variantMeta = SIHUA_VARIANTS[variantId] || SIHUA_VARIANTS.qintian;

    // 基準流年干支與虛歲
    const flowAdYear = (parseInt(baseRocYear, 10) || (new Date().getFullYear() - 1911)) + 1911;
    const flowYearGZ = Cal.getYearGanZhiNumber(flowAdYear);
    const flowSiHua = getSiHuaForStem(flowYearGZ.stemIdx, variantId);
    const virtualAge = Math.max(1, flowAdYear - lunar.lunarYear + 1);

    // 若尚未選擇時辰，回傳「簡盤（生年四化＋農曆資訊）」
    if (!hourOpt) {
      return {
        valid: true,
        hasFullChart: false,
        lunar,
        isLateZi,
        leapNote,
        variantMeta,
        yearStem: Cal.STEMS[yearStemIdx],
        yearBranch: Cal.BRANCHES[yearBranchIdx],
        yearSiHua,
        flowAdYear,
        flowRocYear: flowAdYear - 1911,
        flowYearGZ,
        flowSiHua,
        virtualAge
      };
    }

    const hourBranchIdx = hourOpt.branchIdx;

    // 1. 安命宮、身宮
    const mingIdx = (2 + (effMonth - 1) - hourBranchIdx + 24) % 12;
    const shenIdx = (2 + (effMonth - 1) + hourBranchIdx) % 12;

    // 2. 五虎遁起十二宮天干
    const yinStem = [2, 4, 6, 8, 0][yearStemIdx % 5];

    // 3. 建立 12 宮（以地支 0=子..11=亥 為索引）
    const palaces = [];
    for (let b = 0; b < 12; b++) {
      const offsetFromYin = (b - 2 + 12) % 12;
      const stemIdx = (yinStem + offsetFromYin) % 10;
      const palaceOrder = (mingIdx - b + 12) % 12; // 0=命宮..11=父母
      // 欽天四化來因宮：在寅～亥十宮（b !== 0 && b !== 1）中，宮干等於生年天干者
      const isLaiYin = (b !== 0 && b !== 1) && (stemIdx === yearStemIdx);

      palaces.push({
        branchIdx: b,
        branch: Cal.BRANCHES[b],
        stemIdx,
        stem: Cal.STEMS[stemIdx],
        ganzhi: Cal.STEMS[stemIdx] + Cal.BRANCHES[b],
        palaceOrder,
        name: PALACE_NAMES[palaceOrder],
        isMing: b === mingIdx,
        isShen: b === shenIdx,
        isLaiYin,
        majorStars: [],
        assistStars: [],
        minorStars: [],
        selfOut: [], // 離心自化 ↑
        selfIn: [],  // 向心自化 ↓
        daXianRange: null,
        isCurrentDaXian: false,
        isCurrentFlowYear: b === flowYearGZ.branchIdx
      });
    }

    // 4. 定五行局（依命宮干支納音）
    const mingPalace = palaces[mingIdx];
    const mingNayin = Cal.getGanZhiNayin(mingPalace.stemIdx, mingPalace.branchIdx);
    const bureauNum = mingNayin.bureauNum;
    const bureauLabel = mingNayin.bureauLabel;

    // 5. 安紫微星系 6 星 ＋ 天府星系 8 星
    const ziweiCalc = calcZiWeiPosition(effDay, bureauNum);
    const ziweiIdx = ziweiCalc.pos;
    const tianfuIdx = (4 - ziweiIdx + 12) % 12;

    const ziweiGroup = [
      { name: "紫微", offset: 0 },
      { name: "天機", offset: -1 },
      { name: "太陽", offset: -3 },
      { name: "武曲", offset: -4 },
      { name: "天同", offset: -5 },
      { name: "廉貞", offset: -8 }
    ];
    const tianfuGroup = [
      { name: "天府", offset: 0 },
      { name: "太陰", offset: 1 },
      { name: "貪狼", offset: 2 },
      { name: "巨門", offset: 3 },
      { name: "天相", offset: 4 },
      { name: "天梁", offset: 5 },
      { name: "七殺", offset: 6 },
      { name: "破軍", offset: 10 }
    ];

    // 查詢某星是否具生年四化
    function getBirthSiHuaTag(starName) {
      const hit = yearSiHua.find(x => x.star === starName);
      return hit ? hit.type : null;
    }

    ziweiGroup.forEach(st => {
      const b = (ziweiIdx + st.offset + 24) % 12;
      palaces[b].majorStars.push({
        name: st.name,
        series: "紫微系",
        birthSiHua: getBirthSiHuaTag(st.name)
      });
    });

    tianfuGroup.forEach(st => {
      const b = (tianfuIdx + st.offset + 24) % 12;
      palaces[b].majorStars.push({
        name: st.name,
        series: "天府系",
        birthSiHua: getBirthSiHuaTag(st.name)
      });
    });

    // 6. 安北派 4 顆關鍵飛星輔星（左輔、右弼、文昌、文曲）
    const zuofuIdx = (4 + (effMonth - 1)) % 12;
    const youbiIdx = (10 - (effMonth - 1) + 24) % 12;
    const wenquIdx = (4 + hourBranchIdx) % 12;
    const wenchangIdx = (10 - hourBranchIdx + 24) % 12;

    [
      { name: "左輔", b: zuofuIdx },
      { name: "右弼", b: youbiIdx },
      { name: "文昌", b: wenchangIdx },
      { name: "文曲", b: wenquIdx }
    ].forEach(st => {
      palaces[st.b].assistStars.push({
        name: st.name,
        birthSiHua: getBirthSiHuaTag(st.name)
      });
    });

    // 7. 安參考輔煞星（祿存、擎羊、陀羅、天魁、天鉞）
    const lucunIdx = LUCUN_BRANCH[yearStemIdx];
    const qingyangIdx = (lucunIdx + 1) % 12;
    const tuoluoIdx = (lucunIdx + 11) % 12;
    const kuiIdx = KUI_BRANCH[yearStemIdx];
    const yueIdx = YUE_BRANCH[yearStemIdx];

    palaces[lucunIdx].minorStars.push("祿存");
    palaces[qingyangIdx].minorStars.push("擎羊");
    palaces[tuoluoIdx].minorStars.push("陀羅");
    palaces[kuiIdx].minorStars.push("天魁");
    palaces[yueIdx].minorStars.push("天鉞");

    // 8. 偵測每宮的「離心自化（↑）」與「向心自化（↓）」
    palaces.forEach(p => {
      const oppIdx = (p.branchIdx + 6) % 12;
      const pSiHua = getSiHuaForStem(p.stemIdx, variantId);
      const localStars = new Set([
        ...p.majorStars.map(s => s.name),
        ...p.assistStars.map(s => s.name)
      ]);
      const oppStars = new Set([
        ...palaces[oppIdx].majorStars.map(s => s.name),
        ...palaces[oppIdx].assistStars.map(s => s.name)
      ]);

      pSiHua.forEach(item => {
        if (localStars.has(item.star)) {
          p.selfOut.push({ type: item.type, star: item.star });
        }
        if (oppStars.has(item.star)) {
          p.selfIn.push({ type: item.type, star: item.star, targetPalace: palaces[oppIdx].name });
        }
      });
    });

    // 9. 大限起運（陽男陰女順行、陰男陽女逆行）
    let daXianDir = 0;
    let daXianDirLabel = "未選性別（選擇男／女後顯示大限歲數與現行大命）";
    let currentDaXianPalace = null;
    let daXianSiHua = null;

    if (gender) {
      const isYangYear = Cal.STEM_YINYANG[yearStemIdx] === 1;
      const isMale = gender === "M";
      const isForward = (isYangYear && isMale) || (!isYangYear && !isMale);
      daXianDir = isForward ? 1 : -1;
      daXianDirLabel = `${isYangYear ? "陽" : "陰"}${isMale ? "男" : "女"}${isForward ? "順行" : "逆行"}（${bureauLabel}）`;

      for (let step = 0; step < 12; step++) {
        const b = (mingIdx + daXianDir * step + 24) % 12;
        const ageStart = bureauNum + step * 10;
        const ageEnd = ageStart + 9;
        palaces[b].daXianRange = `${ageStart}–${ageEnd}`;
        if (virtualAge >= ageStart && virtualAge <= ageEnd) {
          palaces[b].isCurrentDaXian = true;
          currentDaXianPalace = palaces[b];
          daXianSiHua = getSiHuaForStem(palaces[b].stemIdx, variantId);
        }
      }
    }

    // 10. 計算當前選中宮位的宮干飛星（預設命宮）
    const activeFlyBranch = (selectedFlyBranch !== null && selectedFlyBranch !== undefined && selectedFlyBranch >= 0 && selectedFlyBranch < 12)
      ? Number(selectedFlyBranch)
      : mingIdx;
    const activeFlying = computePalaceFlying(palaces, activeFlyBranch, variantId);

    const laiYinPalace = palaces.find(p => p.isLaiYin) || null;
    const flowYearPalace = palaces[flowYearGZ.branchIdx];

    // 11. 完整安星公式推導紀錄（供「運算公式」面板展開閱讀）
    const formulas = {
      lunarRule: isLateZi
        ? `晚子時（23:00–23:59）依紫微慣例換次日農曆 → ${lunar.formatted}（${leapNote}）；紫微以農曆正月初一換年干支（${lunar.yearGanZhi}年）。`
        : `國曆轉農曆 → ${lunar.formatted}（${leapNote}）；紫微以農曆正月初一換年干支（${lunar.yearGanZhi}年）。`,
      mingShenRule:
        `命宮＝寅宮起正月順數至 ${effMonth} 月、再逆數至${hourOpt.shortLabel}(${Cal.BRANCHES[hourBranchIdx]}) → 「${Cal.BRANCHES[mingIdx]}宮」；` +
        `身宮＝寅宮起正月順數至 ${effMonth} 月、再順數至${hourOpt.shortLabel} → 「${Cal.BRANCHES[shenIdx]}宮（${palaces[shenIdx].name}）」。`,
      bureauRule:
        `五虎遁：${Cal.STEMS[yearStemIdx]}年起${Cal.STEMS[yinStem]}寅，得命宮干支「${mingPalace.ganzhi}」，查納音為「${mingNayin.name}（${mingNayin.el}）」→ 定為「${bureauLabel}」；` +
        (laiYinPalace ? `來因宮（宮干同生年干「${Cal.STEMS[yearStemIdx]}」）落於「${laiYinPalace.name}（${laiYinPalace.ganzhi}）」。` : ""),
      ziweiTianfuRule:
        `${ziweiCalc.formula}；天府與紫微對稱於寅申軸（4 − ${ziweiIdx} mod 12 = ${tianfuIdx}）→ 天府在「${Cal.BRANCHES[tianfuIdx]}宮」。`,
      assistRule:
        `左輔＝辰起正月順數生月 → ${Cal.BRANCHES[zuofuIdx]}；右弼＝戌起正月逆數生月 → ${Cal.BRANCHES[youbiIdx]}；` +
        `文曲＝辰起子時順數生時 → ${Cal.BRANCHES[wenquIdx]}；文昌＝戌起子時逆數生時 → ${Cal.BRANCHES[wenchangIdx]}。`,
      daXianRule: gender
        ? `${daXianDirLabel}，由命宮起 ${bureauNum} 歲、每宮管十年；目前基準年 ${flowAdYear}（虛歲 ${virtualAge} 歲）` +
          (currentDaXianPalace ? `行「${currentDaXianPalace.name}（${currentDaXianPalace.ganzhi}，${currentDaXianPalace.daXianRange}歲）」大限` : "尚未進入第一大限") +
          `，流年太歲落「${flowYearPalace.name}（${flowYearPalace.branch}宮）」。`
        : "選擇性別（男／女）後，將依「陽男陰女順行、陰男陽女逆行」自動排入 12 宮大限歲數與大限四化。"
    };

    return {
      valid: true,
      hasFullChart: true,
      lunar,
      effMonth,
      effDay,
      isLateZi,
      hourOpt,
      leapNote,
      variantMeta,
      yearStemIdx,
      yearBranchIdx,
      yearStem: Cal.STEMS[yearStemIdx],
      yearBranch: Cal.BRANCHES[yearBranchIdx],
      mingIdx,
      shenIdx,
      mingPalace,
      shenPalace: palaces[shenIdx],
      laiYinPalace,
      bureauNum,
      bureauLabel,
      mingNayin,
      palaces,
      yearSiHua,
      daXianDir,
      daXianDirLabel,
      currentDaXianPalace,
      daXianSiHua,
      flowAdYear,
      flowRocYear: flowAdYear - 1911,
      flowYearGZ,
      flowYearPalace,
      flowSiHua,
      virtualAge,
      activeFlyBranch,
      activeFlying,
      formulas
    };
  }

  global.XuZiWeiNorth = {
    PALACE_NAMES,
    GRID_BRANCH_ORDER,
    SIHUA_TYPES,
    SIHUA_VARIANTS,
    getSiHuaForStem,
    calcZiWeiPosition,
    computePalaceFlying,
    analyzeZiWei
  };
})(window);
