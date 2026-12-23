/**
 * ============================================================================
 * 序・五行派八字排盤與生剋流通公式引擎
 * ============================================================================
 * 遵循台灣現代五行派核心法則：
 *   1. 天干歸天干、地支歸地支，完全分論（不看格局、不看身強身弱、不看藏干）
 *   2. 運算順序：先論合（天干五合／地支六合，合絆失用）→ 再論連續相生 → 最後論相剋
 *   3. 相生可通關（A→B→C 則 A 不剋 C）；天干官殺無印通關、無食傷制化則「日主受剋」
 *   4. 本命 vs 大運＋流年（＋流月）疊盤對照，自動列出十神（財/官/印/食傷/比劫）增減與完整推導算式
 */
(function (global) {
  "use strict";

  const Cal = global.XuCalendar;

  // 天干五合表（stemIdx 配對）
  const STEM_COMBINES = [
    { a: 0, b: 5, label: "甲己合" },
    { a: 1, b: 6, label: "乙庚合" },
    { a: 2, b: 7, label: "丙辛合" },
    { a: 3, b: 8, label: "丁壬合" },
    { a: 4, b: 9, label: "戊癸合" }
  ];

  // 地支六合表（branchIdx 配對）
  const BRANCH_COMBINES = [
    { a: 0, b: 1,  label: "子丑合" },
    { a: 2, b: 11, label: "寅亥合" },
    { a: 3, b: 10, label: "卯戌合" },
    { a: 4, b: 9,  label: "辰酉合" },
    { a: 5, b: 8,  label: "巳申合" },
    { a: 6, b: 7,  label: "午未合" }
  ];

  // 地支六沖表（作為輔助觀察提示）
  const BRANCH_CLASHES = [
    { a: 0, b: 6,  label: "子午沖" },
    { a: 1, b: 7,  label: "丑未沖" },
    { a: 2, b: 8,  label: "寅申沖" },
    { a: 3, b: 9,  label: "卯酉沖" },
    { a: 4, b: 10, label: "辰戌沖" },
    { a: 5, b: 11, label: "巳亥沖" }
  ];

  // 取得流月 12 個月（寅月～丑月，依流年五虎遁起干）
  function getFlowMonthsForYear(adYear) {
    const yPillar = Cal.getYearGanZhiNumber(adYear);
    const startStem = [2, 4, 6, 8, 0][yPillar.stemIdx % 5];
    const jieNames = ["立春(寅)", "驚蟄(卯)", "清明(辰)", "立夏(巳)", "芒種(午)", "小暑(未)", "立秋(申)", "白露(酉)", "寒露(戌)", "立冬(亥)", "大雪(子)", "小寒(丑)"];
    const list = [];
    for (let i = 0; i < 12; i++) {
      const bIdx = (2 + i) % 12;
      const sIdx = (startStem + i) % 10;
      const gz = Cal.getGanZhiByIndices(sIdx, bIdx);
      list.push({
        order: i + 1,
        label: jieNames[i],
        ...gz
      });
    }
    return list;
  }

  // 計算大運（需性別 M/F）
  function computeDaYun(fp, gender) {
    if (!gender) {
      return {
        available: false,
        direction: 0,
        directionLabel: "未選性別（選擇男／女後自動計算大運順逆與起運歲數）",
        startAge: null,
        startYear: null,
        formula: "大運順逆規則：陽男陰女順排、陰男陽女逆排；每 3 天折算 1 歲、1 天折算 4 個月。",
        list: []
      };
    }

    const isYangYear = fp.yearPillar.stemYY === 1;
    const isMale = gender === "M";
    const isForward = (isYangYear && isMale) || (!isYangYear && !isMale);
    const direction = isForward ? 1 : -1;
    const dirName = isForward ? "順排" : "逆排";

    const diffDays = isForward
      ? Math.max(0, fp.nextJie.jdUtc - fp.birthJdUtc)
      : Math.max(0, fp.birthJdUtc - fp.currentJie.jdUtc);

    const exactYears = diffDays / 3.0;
    const fullYears = Math.floor(exactYears);
    const remMonths = Math.round((exactYears - fullYears) * 12);
    const startAgeNominal = Math.max(1, Math.round(exactYears) + 1); // 台灣常用虛歲起運
    const startSolarYear = fp.baziYear + Math.round(exactYears);

    const list = [];
    for (let step = 1; step <= 8; step++) {
      const gz = Cal.getGanZhiFrom60(fp.monthPillar.idx60 + direction * step);
      const ageStart = startAgeNominal + (step - 1) * 10;
      const ageEnd = ageStart + 9;
      const yearStart = startSolarYear + (step - 1) * 10;
      const yearEnd = yearStart + 9;
      list.push({
        step,
        ...gz,
        ageStart,
        ageEnd,
        yearStart,
        yearEnd,
        rocYearStart: yearStart - 1911,
        rocYearEnd: yearEnd - 1911
      });
    }

    const targetJie = isForward ? fp.nextJie : fp.currentJie;
    const formula =
      `${fp.yearPillar.stem}為${isYangYear ? "陽干" : "陰干"}、${isMale ? "男命" : "女命"} → ${dirName}；` +
      `距離${isForward ? "下一個" : "上一個"}節令「${targetJie.name}（${targetJie.formatted}）」約 ${diffDays.toFixed(2)} 天，` +
      `÷ 3 ＝ ${fullYears} 年 ${remMonths} 個月（約虛歲 ${startAgeNominal} 歲／西元 ${startSolarYear} 年上運）。`;

    return {
      available: true,
      direction,
      directionLabel: `${isYangYear ? "陽" : "陰"}${isMale ? "男" : "女"}${dirName}・約 ${startAgeNominal} 歲上運`,
      diffDays: Number(diffDays.toFixed(2)),
      startAge: startAgeNominal,
      startSolarYear,
      formula,
      list
    };
  }

  // =========================================================================
  // 核心：五行派生剋流通演算（天干／地支共用架構，天干附日主受剋判定）
  // =========================================================================
  function evaluateTrackFlow(items, kind, dayStemIdx) {
    // items: [{ id, source, char, idx, el, isDayMaster }]
    const isStem = kind === "stem";
    const combineTable = isStem ? STEM_COMBINES : BRANCH_COMBINES;
    const dayEl = Cal.STEM_ELEMENT[dayStemIdx];
    const dayMasterItem = isStem ? items.find(x => x.isDayMaster) : null;

    // 複製清單進行合絆消去（天干中「日主」單獨檢視是否被合，不參與普通相生剋出）
    const active = items.filter(x => !x.isDayMaster).map(x => ({ ...x, combined: false }));
    const combinesFound = [];
    let dayMasterCombinedWith = null;

    // 1. 先檢查天干日主是否被歲運或其他干合走
    if (isStem && dayMasterItem) {
      const dmPair = combineTable.find(p => p.a === dayMasterItem.idx || p.b === dayMasterItem.idx);
      if (dmPair) {
        const partnerIdx = dmPair.a === dayMasterItem.idx ? dmPair.b : dmPair.a;
        // 優先看歲運（大運/流年/流月）來合日主，再看本命鄰干
        const partner = active.find(x => !x.combined && x.idx === partnerIdx && x.isFortune) ||
                        active.find(x => !x.combined && x.idx === partnerIdx);
        if (partner) {
          partner.combined = true;
          dayMasterCombinedWith = {
            pairLabel: dmPair.label,
            partner
          };
          combinesFound.push({
            label: dmPair.label,
            isDayMasterCombine: true,
            desc: `${partner.source}「${partner.char}」合 日主「${dayMasterItem.char}」（${dmPair.label}，日主被合、${partner.char}失用）`
          });
        }
      }
    }

    // 2. 優先處理「歲運合本命」，再處理「本命互合」或「歲運互合」
    function tryCombinePairs(preferFortuneWithNatal) {
      let matched = true;
      while (matched) {
        matched = false;
        for (let i = 0; i < active.length; i++) {
          if (active[i].combined) continue;
          for (let j = i + 1; j < active.length; j++) {
            if (active[j].combined) continue;
            if (preferFortuneWithNatal && active[i].isFortune === active[j].isFortune) continue;
            const pair = combineTable.find(
              p => (p.a === active[i].idx && p.b === active[j].idx) || (p.b === active[i].idx && p.a === active[j].idx)
            );
            if (pair) {
              active[i].combined = true;
              active[j].combined = true;
              combinesFound.push({
                label: pair.label,
                isDayMasterCombine: false,
                a: active[i],
                b: active[j],
                desc: `${active[i].source}「${active[i].char}(${active[i].el})」合 ${active[j].source}「${active[j].char}(${active[j].el})」（${pair.label}絆住）`
              });
              matched = true;
              break;
            }
          }
          if (matched) break;
        }
      }
    }
    tryCombinePairs(true);
    tryCombinePairs(false);

    // 地支六沖標記（供五行派輔助參考）
    const clashesFound = [];
    if (!isStem) {
      const survivorsTemp = active.filter(x => !x.combined);
      for (let i = 0; i < survivorsTemp.length; i++) {
        for (let j = i + 1; j < survivorsTemp.length; j++) {
          const cl = BRANCH_CLASHES.find(
            p => (p.a === survivorsTemp[i].idx && p.b === survivorsTemp[j].idx) ||
                 (p.b === survivorsTemp[i].idx && p.a === survivorsTemp[j].idx)
          );
          if (cl) {
            clashesFound.push(`${survivorsTemp[i].source}${survivorsTemp[i].char}沖${survivorsTemp[j].source}${survivorsTemp[j].char}（${cl.label}）`);
          }
        }
      }
    }

    // 3. 統計存活五行個數
    const counts = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
    const survivorItems = active.filter(x => !x.combined);
    survivorItems.forEach(x => {
      counts[x.el] = (counts[x.el] || 0) + 1;
    });

    const presentEls = Cal.ELEMENTS.filter(el => counts[el] > 0);

    // 4. 建構連續相生鏈（木→火→土→金→水→木）
    const chains = [];
    let isFullCycle = false;
    if (presentEls.length === 5) {
      isFullCycle = true;
      chains.push(["木", "火", "土", "金", "水"]);
    } else if (presentEls.length > 0) {
      // 找每一條鏈的起點：該五行存在，但生它的前驅五行不存在
      const prevOf = { 木: "水", 火: "木", 土: "火", 金: "土", 水: "金" };
      const starts = presentEls.filter(el => counts[prevOf[el]] === 0);
      starts.forEach(st => {
        const chain = [st];
        let curr = st;
        while (counts[Cal.ELEMENT_GEN[curr]] > 0 && chain.length < 5) {
          curr = Cal.ELEMENT_GEN[curr];
          chain.push(curr);
        }
        chains.push(chain);
      });
    }

    // 5. 判定相剋與通關
    const controls = [];
    const injuredEls = {};
    if (!isFullCycle) {
      presentEls.forEach(attacker => {
        const target = Cal.ELEMENT_CTRL[attacker];
        if (counts[target] > 0) {
          const bridge = Cal.ELEMENT_GEN[attacker]; // attacker -> bridge -> target
          if (counts[bridge] > 0) {
            controls.push({
              attacker,
              target,
              bridged: true,
              bridge,
              desc: `${attacker}本剋${target}，但有「${bridge}」通關（${attacker}→${bridge}→${target}），化剋為生`
            });
          } else {
            injuredEls[target] = (injuredEls[target] || 0) + 1;
            controls.push({
              attacker,
              target,
              bridged: false,
              bridge: null,
              desc: `${attacker}(${counts[attacker]}) 剋 ${target}(${counts[target]})（缺${bridge}通關 → ${target}受傷）`
            });
          }
        }
      });
    }

    // 6. 天干專屬：日主受剋判定
    let dayMasterStatus = null;
    if (isStem) {
      const gsEl = Cal.ELEMENTS.find(el => Cal.ELEMENT_CTRL[el] === dayEl); // 官殺
      const yinEl = Cal.ELEMENTS.find(el => Cal.ELEMENT_GEN[el] === dayEl); // 印星
      const ssEl = Cal.ELEMENT_GEN[dayEl]; // 食傷
      const gsCount = counts[gsEl] || 0;
      const yinCount = counts[yinEl] || 0;
      const ssCount = counts[ssEl] || 0;

      if (gsCount > 0) {
        if (yinCount > 0) {
          dayMasterStatus = {
            attacked: false,
            level: "safe",
            title: "官印相生（日主安穩）",
            desc: `天干雖有官殺「${gsEl}(${gsCount})」，但有印星「${yinEl}(${yinCount})」通關（${gsEl}→${yinEl}→日主${dayEl}），日主不受剋。`
          };
        } else if (ssCount > 0) {
          dayMasterStatus = {
            attacked: false,
            level: "warn",
            title: "食傷制官殺（護主）",
            desc: `天干官殺「${gsEl}(${gsCount})」見食傷「${ssEl}(${ssCount})」反制（${ssEl}剋${gsEl}），暫解日主受剋危機。`
          };
        } else {
          dayMasterStatus = {
            attacked: true,
            level: "danger",
            title: "⚠️ 日主受剋",
            desc: `天干官殺「${gsEl}(${gsCount})」無印星「${yinEl}」通關、亦無食傷「${ssEl}」制化，直接攻剋日主「${dayEl}」！解方：逢${yinEl}(印星)通關或${ssEl}(食傷)反制。`
          };
        }
      } else {
        dayMasterStatus = {
          attacked: false,
          level: "safe",
          title: dayMasterCombinedWith ? `日主被合（${dayMasterCombinedWith.pairLabel}）` : "日主平穩（無受剋）",
          desc: dayMasterCombinedWith
            ? `日主「${dayMasterItem.char}」被${dayMasterCombinedWith.partner.source}「${dayMasterCombinedWith.partner.char}」合絆，無官殺直接攻身。`
            : `天干無有效官殺直接剋身，日主「${dayEl}」狀態平穩。`
        };
      }
    }

    // 7. 計算各五行的有效得分（供本命 vs 歲運十神比較）
    // 規則：每個存活 +1；若該五行被直接剋傷，標記受傷（分數扣減至負值或減半以顯著反映受傷）
    const elementScores = {};
    Cal.ELEMENTS.forEach(el => {
      const base = counts[el] || 0;
      const hurt = Boolean(injuredEls[el]);
      elementScores[el] = {
        count: base,
        injured: hurt,
        score: hurt ? -1 : base,
        group: Cal.getTenGodGroupByElement(dayEl, el)
      };
    });

    // 組合可讀的連續流通算式字串
    const chainStrings = chains.map(ch =>
      ch.map(el => `${el}(${counts[el]})`).join(" → ") + (isFullCycle ? " → (循環通關)" : "")
    );
    const activeControls = controls.filter(c => !c.bridged);

    return {
      kind,
      items,
      survivorItems,
      combinesFound,
      clashesFound,
      counts,
      chains,
      chainStrings,
      isFullCycle,
      controls,
      activeControls,
      injuredEls,
      dayMasterCombinedWith,
      dayMasterStatus,
      elementScores
    };
  }

  // 比較「本命」與「本命＋歲運」的十神增減變化
  function compareTenGodDelta(natalFlow, combinedFlow, dayStemIdx) {
    const dayEl = Cal.STEM_ELEMENT[dayStemIdx];
    const groupsOrder = ["官殺", "財星", "食傷", "印星", "比劫"];
    return groupsOrder.map(groupName => {
      const el = Cal.ELEMENTS.find(e => Cal.getTenGodGroupByElement(dayEl, e) === groupName);
      const n = natalFlow.elementScores[el];
      const c = combinedFlow.elementScores[el];

      let status = "flat";
      let symbol = "＝";
      let note = "";

      if (c.injured && !n.injured) {
        status = "down";
        symbol = "↓ 受傷";
        note = `原(${n.count}) → 歲運受剋`;
      } else if (!c.injured && n.injured) {
        status = "up";
        symbol = "↑ 脫困";
        note = c.count > 0 ? `原受剋 → 歲運解救(${c.count})` : "原受剋 → 合走避凶";
      } else if (c.injured && n.injured) {
        status = "down";
        symbol = "↓ 仍傷";
        note = `本命與歲運皆受剋`;
      } else if (c.count > n.count) {
        status = "up";
        symbol = "↑ 增強";
        note = `${n.count} → ${c.count}`;
      } else if (c.count < n.count) {
        status = "down";
        symbol = "↓ 減弱";
        note = `${n.count} → ${c.count}（被合絆）`;
      } else {
        status = "flat";
        symbol = "＝ 平穩";
        note = `維持 ${c.count}`;
      }

      return {
        group: groupName,
        el,
        natalCount: n.count,
        natalInjured: n.injured,
        combinedCount: c.count,
        combinedInjured: c.injured,
        status,
        symbol,
        note
      };
    });
  }

  // =========================================================================
  // 主入口：建立完整五行派八字排盤物件
  // =========================================================================
  function analyzeBaZi(options) {
    const {
      solarYear,
      solarMonth,
      solarDay,
      hourCode,
      gender,
      baseRocYear,
      selectedDaYunStep, // null 表示自動對齊基準年
      selectedFlowMonthOrder // 0 或 null 表示不疊流月，1..12 表示寅月..丑月
    } = options;

    const fp = Cal.computeFourPillars(solarYear, solarMonth, solarDay, hourCode);
    const daYun = computeDaYun(fp, gender);
    const dayStemIdx = fp.dayPillar.stemIdx;

    // 鎖定流年（依系統基準民國年）
    const flowAdYear = (parseInt(baseRocYear, 10) || (new Date().getFullYear() - 1911)) + 1911;
    const flowYearPillar = Cal.getYearGanZhiNumber(flowAdYear);
    const flowMonths = getFlowMonthsForYear(flowAdYear);
    const flowMonthPillar = selectedFlowMonthOrder
      ? flowMonths.find(m => m.order === Number(selectedFlowMonthOrder)) || null
      : null;

    // 自動決定當前激活大運（若未手動指定，依基準年自動匹配）
    let activeDaYun = null;
    if (daYun.available && daYun.list.length > 0) {
      if (selectedDaYunStep) {
        activeDaYun = daYun.list.find(d => d.step === Number(selectedDaYunStep)) || daYun.list[0];
      } else {
        activeDaYun =
          daYun.list.find(d => flowAdYear >= d.yearStart && flowAdYear <= d.yearEnd) ||
          (flowAdYear < daYun.list[0].yearStart ? null : daYun.list[daYun.list.length - 1]);
      }
    }

    // 整理四柱結構（含各柱十神）
    const pillars = [
      { key: "hour",  label: "時柱", pillar: fp.hourPillar },
      { key: "day",   label: "日柱", pillar: fp.dayPillar, isDay: true },
      { key: "month", label: "月柱", pillar: fp.monthPillar },
      { key: "year",  label: "年柱", pillar: fp.yearPillar }
    ].map(col => {
      if (!col.pillar) {
        return {
          ...col,
          empty: true,
          stemTenGod: "未知",
          branchTenGod: "未知"
        };
      }
      const p = col.pillar;
      return {
        ...col,
        empty: false,
        stemTenGod: col.isDay ? "日主" : Cal.getTenGodInfo(dayStemIdx, p.stemEl, p.stemYY).name,
        branchTenGod: Cal.getTenGodInfo(dayStemIdx, p.branchEl, p.branchYY).name
      };
    });

    // 本命天干與地支清單
    const natalStems = [];
    const natalBranches = [];
    [
      { source: "年", p: fp.yearPillar, isDay: false },
      { source: "月", p: fp.monthPillar, isDay: false },
      { source: "日", p: fp.dayPillar, isDay: true },
      { source: "時", p: fp.hourPillar, isDay: false }
    ].forEach(entry => {
      if (!entry.p) return;
      natalStems.push({
        source: entry.isDay ? "日主" : `${entry.source}干`,
        char: entry.p.stem,
        idx: entry.p.stemIdx,
        el: entry.p.stemEl,
        isDayMaster: entry.isDay,
        isFortune: false
      });
      natalBranches.push({
        source: `${entry.source}支`,
        char: entry.p.branch,
        idx: entry.p.branchIdx,
        el: entry.p.branchEl,
        isDayMaster: false,
        isFortune: false
      });
    });

    // 疊盤（本命 + 大運 + 流年 + 可選流月）
    const combinedStems = [...natalStems];
    const combinedBranches = [...natalBranches];
    if (activeDaYun) {
      combinedStems.push({
        source: "大運",
        char: activeDaYun.stem,
        idx: activeDaYun.stemIdx,
        el: activeDaYun.stemEl,
        isDayMaster: false,
        isFortune: true
      });
      combinedBranches.push({
        source: "大運",
        char: activeDaYun.branch,
        idx: activeDaYun.branchIdx,
        el: activeDaYun.branchEl,
        isDayMaster: false,
        isFortune: true
      });
    }
    combinedStems.push({
      source: "流年",
      char: flowYearPillar.stem,
      idx: flowYearPillar.stemIdx,
      el: flowYearPillar.stemEl,
      isDayMaster: false,
      isFortune: true
    });
    combinedBranches.push({
      source: "流年",
      char: flowYearPillar.branch,
      idx: flowYearPillar.branchIdx,
      el: flowYearPillar.branchEl,
      isDayMaster: false,
      isFortune: true
    });
    if (flowMonthPillar) {
      combinedStems.push({
        source: "流月",
        char: flowMonthPillar.stem,
        idx: flowMonthPillar.stemIdx,
        el: flowMonthPillar.stemEl,
        isDayMaster: false,
        isFortune: true
      });
      combinedBranches.push({
        source: "流月",
        char: flowMonthPillar.branch,
        idx: flowMonthPillar.branchIdx,
        el: flowMonthPillar.branchEl,
        isDayMaster: false,
        isFortune: true
      });
    }

    const natalStemFlow = evaluateTrackFlow(natalStems, "stem", dayStemIdx);
    const natalBranchFlow = evaluateTrackFlow(natalBranches, "branch", dayStemIdx);
    const combinedStemFlow = evaluateTrackFlow(combinedStems, "stem", dayStemIdx);
    const combinedBranchFlow = evaluateTrackFlow(combinedBranches, "branch", dayStemIdx);

    const stemDelta = compareTenGodDelta(natalStemFlow, combinedStemFlow, dayStemIdx);
    const branchDelta = compareTenGodDelta(natalBranchFlow, combinedBranchFlow, dayStemIdx);

    return {
      fourPillars: fp,
      pillars,
      dayMaster: {
        stem: fp.dayPillar.stem,
        el: fp.dayPillar.stemEl,
        yy: fp.dayPillar.stemYY === 1 ? "陽" : "陰"
      },
      daYun,
      activeDaYun,
      flowAdYear,
      flowRocYear: flowAdYear - 1911,
      flowYearPillar,
      flowMonths,
      flowMonthPillar,
      natalStemFlow,
      natalBranchFlow,
      combinedStemFlow,
      combinedBranchFlow,
      stemDelta,
      branchDelta
    };
  }

  global.XuBaZiWuxing = {
    STEM_COMBINES,
    BRANCH_COMBINES,
    BRANCH_CLASHES,
    getFlowMonthsForYear,
    computeDaYun,
    evaluateTrackFlow,
    analyzeBaZi
  };
})(window);
