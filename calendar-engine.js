/**
 * ============================================================================
 * 序・離線萬年曆、節氣天文演算法與農國曆雙向轉換核心（1900–2100）
 * ============================================================================
 * - 1900–2100 農曆月建與閏月表（經 .NET ChineseLunisolarCalendar 200 年逐年核對）
 * - 二十四節氣精準太陽黃經計算（Jean Meeus Astronomical Algorithms + 牛頓迭代，UTC+8 台灣時間）
 * - 干支四柱、五虎遁、五鼠遁、六十甲子納音與五行局工具
 */
(function (global) {
  "use strict";

  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const ZODIACS = ["鼠", "牛", "虎", "兔", "龍", "蛇", "馬", "羊", "猴", "雞", "狗", "豬"];

  const STEM_ELEMENT = ["木", "木", "火", "火", "土", "土", "金", "金", "水", "水"];
  const STEM_YINYANG = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0]; // 1=陽, 0=陰

  const BRANCH_ELEMENT = ["水", "土", "木", "木", "土", "火", "火", "土", "金", "金", "土", "水"];
  const BRANCH_YINYANG = [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0];

  const ELEMENTS = ["木", "火", "土", "金", "水"];
  const ELEMENT_GEN = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
  const ELEMENT_CTRL = { 木: "土", 土: "水", 水: "火", 火: "金", 金: "木" };

  // 13 種時辰選項（含早子與晚子；null 表示未知時辰）
  const HOUR_OPTIONS = [
    { code: "0",  branchIdx: 0,  label: "早子 (00:00–00:59)", shortLabel: "早子時", midHour: 0.5,  isLateZi: false },
    { code: "1",  branchIdx: 1,  label: "丑時 (01:00–02:59)", shortLabel: "丑時",   midHour: 2.0,  isLateZi: false },
    { code: "2",  branchIdx: 2,  label: "寅時 (03:00–04:59)", shortLabel: "寅時",   midHour: 4.0,  isLateZi: false },
    { code: "3",  branchIdx: 3,  label: "卯時 (05:00–06:59)", shortLabel: "卯時",   midHour: 6.0,  isLateZi: false },
    { code: "4",  branchIdx: 4,  label: "辰時 (07:00–08:59)", shortLabel: "辰時",   midHour: 8.0,  isLateZi: false },
    { code: "5",  branchIdx: 5,  label: "巳時 (09:00–10:59)", shortLabel: "巳時",   midHour: 10.0, isLateZi: false },
    { code: "6",  branchIdx: 6,  label: "午時 (11:00–12:59)", shortLabel: "午時",   midHour: 12.0, isLateZi: false },
    { code: "7",  branchIdx: 7,  label: "未時 (13:00–14:59)", shortLabel: "未時",   midHour: 14.0, isLateZi: false },
    { code: "8",  branchIdx: 8,  label: "申時 (15:00–16:59)", shortLabel: "申時",   midHour: 16.0, isLateZi: false },
    { code: "9",  branchIdx: 9,  label: "酉時 (17:00–18:59)", shortLabel: "酉時",   midHour: 18.0, isLateZi: false },
    { code: "10", branchIdx: 10, label: "戌時 (19:00–20:59)", shortLabel: "戌時",   midHour: 20.0, isLateZi: false },
    { code: "11", branchIdx: 11, label: "亥時 (21:00–22:59)", shortLabel: "亥時",   midHour: 22.0, isLateZi: false },
    { code: "12", branchIdx: 0,  label: "晚子 (23:00–23:59)", shortLabel: "晚子時", midHour: 23.5, isLateZi: true  }
  ];

  // 六十甲子納音（index 0 = 甲子）
  const NAYIN_60 = [
    { name: "海中金", el: "金" }, { name: "海中金", el: "金" },
    { name: "爐中火", el: "火" }, { name: "爐中火", el: "火" },
    { name: "大林木", el: "木" }, { name: "大林木", el: "木" },
    { name: "路旁土", el: "土" }, { name: "路旁土", el: "土" },
    { name: "劍鋒金", el: "金" }, { name: "劍鋒金", el: "金" },
    { name: "山頭火", el: "火" }, { name: "山頭火", el: "火" },
    { name: "澗下水", el: "水" }, { name: "澗下水", el: "水" },
    { name: "城頭土", el: "土" }, { name: "城頭土", el: "土" },
    { name: "白蠟金", el: "金" }, { name: "白蠟金", el: "金" },
    { name: "楊柳木", el: "木" }, { name: "楊柳木", el: "木" },
    { name: "泉中水", el: "水" }, { name: "泉中水", el: "水" },
    { name: "屋上土", el: "土" }, { name: "屋上土", el: "土" },
    { name: "霹靂火", el: "火" }, { name: "霹靂火", el: "火" },
    { name: "松柏木", el: "木" }, { name: "松柏木", el: "木" },
    { name: "長流水", el: "水" }, { name: "長流水", el: "水" },
    { name: "砂中金", el: "金" }, { name: "砂中金", el: "金" },
    { name: "山下火", el: "火" }, { name: "山下火", el: "火" },
    { name: "平地木", el: "木" }, { name: "平地木", el: "木" },
    { name: "壁上土", el: "土" }, { name: "壁上土", el: "土" },
    { name: "金箔金", el: "金" }, { name: "金箔金", el: "金" },
    { name: "覆燈火", el: "火" }, { name: "覆燈火", el: "火" },
    { name: "天河水", el: "水" }, { name: "天河水", el: "水" },
    { name: "大驛土", el: "土" }, { name: "大驛土", el: "土" },
    { name: "釵釧金", el: "金" }, { name: "釵釧金", el: "金" },
    { name: "桑柘木", el: "木" }, { name: "桑柘木", el: "木" },
    { name: "大溪水", el: "水" }, { name: "大溪水", el: "水" },
    { name: "沙中土", el: "土" }, { name: "沙中土", el: "土" },
    { name: "天上火", el: "火" }, { name: "天上火", el: "火" },
    { name: "石榴木", el: "木" }, { name: "石榴木", el: "木" },
    { name: "大海水", el: "水" }, { name: "大海水", el: "水" }
  ];

  const ELEMENT_TO_BUREAU = { 水: 2, 木: 3, 金: 4, 土: 5, 火: 6 };
  const BUREAU_LABELS = { 2: "水二局", 3: "木三局", 4: "金四局", 5: "土五局", 6: "火六局" };

  // 1900–2100 農曆資訊表（index 0 = 1900年；起點 1900-01-31 為農曆 1900 年正月初一）
  const LUNAR_INFO = [
    0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2,
    0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977,
    0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970,
    0x06566, 0x0d4a0, 0x0ea50, 0x16a95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950,
    0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557,
    0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0,
    0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0,
    0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6,
    0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570,
    0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x05ac0, 0x0ab60, 0x096d5, 0x092e0,
    0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5,
    0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930,
    0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530,
    0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45,
    0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0,
    0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0,
    0x092e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4,
    0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0,
    0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d260,
    0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a4d0, 0x0d150, 0x0f252,
    0x0d520
  ];

  const LUNAR_MONTH_NAMES = ["", "正月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "冬月", "臘月"];
  const LUNAR_DAY_NAMES = [
    "",
    "初一", "初二", "初三", "初四", "初五", "初六", "初七", "初八", "初九", "初十",
    "十一", "十二", "十三", "十四", "十五", "十六", "十七", "十八", "十九", "二十",
    "廿一", "廿二", "廿三", "廿四", "廿五", "廿六", "廿七", "廿八", "廿九", "三十"
  ];

  // 12 節令（八字月柱分界，太陽黃經度數與對應月支序：寅=2..丑=1）
  const JIE_DEFS = [
    { name: "小寒", lon: 285, branchIdx: 1,  monthOrder: 12, approxMonth: 1,  approxDay: 6  },
    { name: "立春", lon: 315, branchIdx: 2,  monthOrder: 1,  approxMonth: 2,  approxDay: 4  },
    { name: "驚蟄", lon: 345, branchIdx: 3,  monthOrder: 2,  approxMonth: 3,  approxDay: 6  },
    { name: "清明", lon: 15,  branchIdx: 4,  monthOrder: 3,  approxMonth: 4,  approxDay: 5  },
    { name: "立夏", lon: 45,  branchIdx: 5,  monthOrder: 4,  approxMonth: 5,  approxDay: 6  },
    { name: "芒種", lon: 75,  branchIdx: 6,  monthOrder: 5,  approxMonth: 6,  approxDay: 6  },
    { name: "小暑", lon: 105, branchIdx: 7,  monthOrder: 6,  approxMonth: 7,  approxDay: 7  },
    { name: "立秋", lon: 135, branchIdx: 8,  monthOrder: 7,  approxMonth: 8,  approxDay: 8  },
    { name: "白露", lon: 165, branchIdx: 9,  monthOrder: 8,  approxMonth: 9,  approxDay: 8  },
    { name: "寒露", lon: 195, branchIdx: 10, monthOrder: 9,  approxMonth: 10, approxDay: 8  },
    { name: "立冬", lon: 225, branchIdx: 11, monthOrder: 10, approxMonth: 11, approxDay: 7  },
    { name: "大雪", lon: 255, branchIdx: 0,  monthOrder: 11, approxMonth: 12, approxDay: 7  }
  ];

  // =========================================================================
  // 1. 基礎日期與儒略日（JDN / JD）運算
  // =========================================================================
  function isLeapSolarYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
  }

  function getDaysInSolarMonth(y, m) {
    const days = [0, 31, isLeapSolarYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return days[m] || 30;
  }

  // 格里曆整數儒略日（該日正午 UTC）
  function gregorianToJDN(year, month, day) {
    const a = Math.floor((14 - month) / 12);
    const y = year + 4800 - a;
    const m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y +
      Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
  }

  function jdnToGregorian(jdn) {
    let a = jdn + 32044;
    let b = Math.floor((4 * a + 3) / 146097);
    let c = a - Math.floor((146097 * b) / 4);
    let d = Math.floor((4 * c + 3) / 1461);
    let e = c - Math.floor((1461 * d) / 4);
    let m = Math.floor((5 * e + 2) / 153);
    const day = e - Math.floor((153 * m + 2) / 5) + 1;
    const month = m + 3 - 12 * Math.floor(m / 10);
    const year = 100 * b + d - 4800 + Math.floor(m / 10);
    return { year, month, day };
  }

  // 台灣時間 (UTC+8) 轉成 UTC 浮點儒略日 JD
  function utc8ToJD(year, month, day, hourFloat) {
    const jdn = gregorianToJDN(year, month, day);
    // JDN 對應 UTC 12:00；台灣時間 00:00 = UTC 前一日 16:00 = JDN - 0.5 - 8/24
    return (jdn - 0.5) + ((hourFloat || 0) - 8) / 24.0;
  }

  function jdToUtc8Parts(jdUtc) {
    const jdLocal = jdUtc + 8 / 24.0 + 0.5;
    const jdn = Math.floor(jdLocal);
    const frac = jdLocal - jdn;
    const g = jdnToGregorian(jdn);
    const totalMins = Math.round(frac * 1440);
    let dayAdj = 0;
    let mins = totalMins;
    if (mins >= 1440) {
      mins -= 1440;
      dayAdj = 1;
    }
    const finalG = dayAdj ? jdnToGregorian(jdn + dayAdj) : g;
    const hour = Math.floor(mins / 60);
    const minute = mins % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return {
      year: finalG.year,
      month: finalG.month,
      day: finalG.day,
      hour,
      minute,
      jdUtc,
      formatted: `${finalG.year}/${pad(finalG.month)}/${pad(finalG.day)} ${pad(hour)}:${pad(minute)}`
    };
  }

  // =========================================================================
  // 2. 二十四節氣精準太陽視黃經演算法（VSOP87D 地球黃經＋章動＋光行差，精度 < 20 秒）
  // =========================================================================
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const solarTermCache = {};

  const VSOP87_L0 = [
    [175347046, 0, 0],
    [3341656, 4.6692568, 6283.0758500],
    [34894, 4.62610, 12566.15170],
    [3497, 2.7441, 5753.3849],
    [3418, 2.8289, 3.5231],
    [3136, 3.6277, 77713.7715],
    [2676, 4.4181, 7860.4194],
    [2343, 6.1352, 3930.2097],
    [1324, 0.7425, 11506.7698],
    [1273, 2.0371, 529.6910],
    [1199, 1.1096, 1577.3435],
    [990, 5.233, 5884.927],
    [902, 2.045, 26.298],
    [857, 3.508, 398.149],
    [780, 1.179, 5223.694],
    [753, 2.533, 5507.553],
    [505, 4.583, 18849.228],
    [492, 4.205, 775.523],
    [357, 2.920, 0.067],
    [317, 5.849, 11790.629],
    [284, 1.899, 796.298],
    [271, 0.315, 10977.079],
    [243, 0.345, 5486.778],
    [206, 4.806, 2544.314],
    [205, 1.869, 5573.143],
    [202, 2.458, 6069.777]
  ];
  const VSOP87_L1 = [
    [628331966747, 0, 0],
    [206059, 2.678235, 6283.075850],
    [4303, 2.6351, 12566.1517],
    [425, 1.590, 3.523],
    [119, 5.796, 26.298],
    [109, 2.966, 1577.344]
  ];
  const VSOP87_L2 = [
    [52919, 0, 0],
    [8720, 1.0721, 6283.0758],
    [309, 0.867, 12566.152]
  ];

  function normalizeDeg(deg) {
    let x = deg % 360;
    if (x < 0) x += 360;
    return x;
  }

  // 近似 Delta-T（地球自轉時差，秒），1900–2100 精度足夠用於節氣分鐘級判定
  function estimateDeltaTSeconds(year) {
    if (year >= 2005 && year <= 2050) {
      const t = year - 2000;
      return 62.92 + 0.32217 * t + 0.005589 * t * t;
    }
    if (year >= 1986 && year < 2005) {
      const t = year - 2000;
      return 63.86 + 0.3345 * t - 0.060374 * t * t + 0.0017275 * t * t * t;
    }
    if (year >= 1961 && year < 1986) {
      const t = year - 1975;
      return 45.45 + 1.067 * t - (t * t) / 260;
    }
    if (year >= 1900 && year < 1961) {
      const t = (year - 1900) / 100;
      return -2.79 + 1.494119 * t * 100 - 0.0598939 * t * t * 100 + 0.0061966 * Math.pow(t, 3) * 100;
    }
    const u = (year - 1820) / 100;
    return -20 + 32 * u * u;
  }

  // 計算給定力學儒略日 (JDE) 之太陽視黃經（度，VSOP87D 精度）
  function apparentSolarLongitude(jde) {
    const tau = (jde - 2451545.0) / 365250.0;
    const T = tau * 10.0;
    let l0 = 0;
    for (let i = 0; i < VSOP87_L0.length; i++) {
      l0 += VSOP87_L0[i][0] * Math.cos(VSOP87_L0[i][1] + VSOP87_L0[i][2] * tau);
    }
    let l1 = 0;
    for (let i = 0; i < VSOP87_L1.length; i++) {
      l1 += VSOP87_L1[i][0] * Math.cos(VSOP87_L1[i][1] + VSOP87_L1[i][2] * tau);
    }
    let l2 = 0;
    for (let i = 0; i < VSOP87_L2.length; i++) {
      l2 += VSOP87_L2[i][0] * Math.cos(VSOP87_L2[i][1] + VSOP87_L2[i][2] * tau);
    }
    const lRad = (l0 + l1 * tau + l2 * tau * tau) / 1e8;
    const theta = normalizeDeg(lRad * RAD2DEG + 180.0) - 0.09033 / 3600.0;

    // 黃經章動 Δψ（Meeus Ch. 22）
    const om = (125.04452 - 1934.136261 * T) * DEG2RAD;
    const ls = (280.4665 + 36000.7698 * T) * DEG2RAD;
    const lm = (218.3165 + 481267.8813 * T) * DEG2RAD;
    const dPsi = (-17.20 * Math.sin(om) - 1.32 * Math.sin(2 * ls) - 0.23 * Math.sin(2 * lm) + 0.21 * Math.sin(2 * om)) / 3600.0;

    // 周年光行差 (-20.4898" / R)
    const M = (357.52911 + 35999.05029 * T) * DEG2RAD;
    const R = 1.00014 - 0.01671 * Math.cos(M) - 0.00014 * Math.cos(2 * M);
    const aberr = -20.4898 / (3600.0 * R);

    return normalizeDeg(theta + dPsi + aberr);
  }

  function getJieTermForYear(year, jieIndex) {
    const cacheKey = `${year}_${jieIndex}`;
    if (solarTermCache[cacheKey]) return solarTermCache[cacheKey];

    const def = JIE_DEFS[jieIndex];
    let jde = utc8ToJD(year, def.approxMonth, def.approxDay, 12);
    for (let iter = 0; iter < 12; iter++) {
      const lon = apparentSolarLongitude(jde);
      let diff = def.lon - lon;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      // 太陽每日平均移動 0.9856474 度，加上橢圓軌道速度微調
      const stepDays = diff / 0.9856474;
      jde += stepDays;
      if (Math.abs(stepDays) < 1e-6) break;
    }

    const deltaTDays = estimateDeltaTSeconds(year) / 86400.0;
    const jdUtc = jde - deltaTDays;
    const parts = jdToUtc8Parts(jdUtc);
    const result = {
      ...parts,
      name: def.name,
      lon: def.lon,
      branchIdx: def.branchIdx,
      monthOrder: def.monthOrder,
      solarYear: year
    };
    solarTermCache[cacheKey] = result;
    return result;
  }

  // 取得涵蓋該年份前後的所有節令序列（方便八字月柱與大運順逆起運精準測距）
  function getSurroundingJieTerms(year) {
    const list = [];
    for (let y = year - 1; y <= year + 1; y++) {
      for (let i = 0; i < JIE_DEFS.length; i++) {
        list.push(getJieTermForYear(y, i));
      }
    }
    list.sort((a, b) => a.jdUtc - b.jdUtc);
    return list;
  }

  // =========================================================================
  // 3. 1900–2100 農曆 ↔ 國曆雙向轉換
  // =========================================================================
  function getLunarLeapMonth(lunarYear) {
    const info = LUNAR_INFO[lunarYear - 1900];
    if (info === undefined) return 0;
    return info & 0xf;
  }

  function getLunarLeapDays(lunarYear) {
    const leapMonth = getLunarLeapMonth(lunarYear);
    if (!leapMonth) return 0;
    return (LUNAR_INFO[lunarYear - 1900] & 0x10000) ? 30 : 29;
  }

  function getLunarMonthDays(lunarYear, lunarMonth, isLeap) {
    const info = LUNAR_INFO[lunarYear - 1900];
    if (info === undefined) return 30;
    if (isLeap) {
      return getLunarLeapMonth(lunarYear) === lunarMonth ? getLunarLeapDays(lunarYear) : 0;
    }
    return (info & (0x10000 >> lunarMonth)) ? 30 : 29;
  }

  function getLunarYearDays(lunarYear) {
    const info = LUNAR_INFO[lunarYear - 1900];
    if (info === undefined) return 354;
    let sum = 348; // 12 * 29
    for (let bit = 0x8000; bit > 0x8; bit >>= 1) {
      if (info & bit) sum += 1;
    }
    return sum + getLunarLeapDays(lunarYear);
  }

  const BASE_LUNAR_JDN = gregorianToJDN(1900, 1, 31); // 1900-01-31 = 農曆 1900 正月初一

  function solarToLunar(year, month, day) {
    if (year < 1900 || year > 2100) {
      return { valid: false, error: "僅支援西元 1900–2100 年（民國 -11～189 年）" };
    }
    const targetJdn = gregorianToJDN(year, month, day);
    let offset = targetJdn - BASE_LUNAR_JDN;
    if (offset < 0) {
      return { valid: false, error: "日期早於 1900/01/31" };
    }

    let lunarYear = 1900;
    let daysInYear = 0;
    while (lunarYear <= 2100) {
      daysInYear = getLunarYearDays(lunarYear);
      if (offset < daysInYear) break;
      offset -= daysInYear;
      lunarYear++;
    }
    if (lunarYear > 2100) {
      return { valid: false, error: "日期超出 2100 農曆年末" };
    }

    const leapMonth = getLunarLeapMonth(lunarYear);
    let isLeap = false;
    let lunarMonth = 1;
    for (let m = 1; m <= 12; m++) {
      const mDays = getLunarMonthDays(lunarYear, m, false);
      if (offset < mDays) {
        lunarMonth = m;
        isLeap = false;
        break;
      }
      offset -= mDays;
      if (leapMonth === m) {
        const lDays = getLunarLeapDays(lunarYear);
        if (offset < lDays) {
          lunarMonth = m;
          isLeap = true;
          break;
        }
        offset -= lDays;
      }
    }

    const lunarDay = offset + 1;
    const yearIdx = ((lunarYear - 1984) % 60 + 60) % 60;
    const stemIdx = yearIdx % 10;
    const branchIdx = yearIdx % 12;

    return {
      valid: true,
      solarYear: year,
      solarMonth: month,
      solarDay: day,
      lunarYear,
      lunarRocYear: lunarYear - 1911,
      lunarMonth,
      lunarDay,
      isLeap,
      yearStemIdx: stemIdx,
      yearBranchIdx: branchIdx,
      yearGanZhi: STEMS[stemIdx] + BRANCHES[branchIdx],
      zodiac: ZODIACS[branchIdx],
      lunarMonthText: (isLeap ? "閏" : "") + LUNAR_MONTH_NAMES[lunarMonth],
      lunarDayText: LUNAR_DAY_NAMES[lunarDay] || `${lunarDay}日`,
      formatted: `${STEMS[stemIdx]}${BRANCHES[branchIdx]}年 ${(isLeap ? "閏" : "")}${LUNAR_MONTH_NAMES[lunarMonth]}${LUNAR_DAY_NAMES[lunarDay]}`
    };
  }

  function lunarToSolar(lunarYear, lunarMonth, lunarDay, isLeap) {
    if (lunarYear < 1900 || lunarYear > 2100) {
      return { valid: false, error: "農曆年份需介於西元 1900–2100 年" };
    }
    const leapMonth = getLunarLeapMonth(lunarYear);
    const useLeap = Boolean(isLeap && leapMonth === lunarMonth);
    const maxDays = getLunarMonthDays(lunarYear, lunarMonth, useLeap);
    const safeDay = Math.min(Math.max(1, lunarDay), maxDays);

    let offset = 0;
    for (let y = 1900; y < lunarYear; y++) {
      offset += getLunarYearDays(y);
    }
    for (let m = 1; m < lunarMonth; m++) {
      offset += getLunarMonthDays(lunarYear, m, false);
      if (leapMonth === m) offset += getLunarLeapDays(lunarYear);
    }
    if (useLeap) {
      offset += getLunarMonthDays(lunarYear, lunarMonth, false);
    }
    offset += (safeDay - 1);

    const g = jdnToGregorian(BASE_LUNAR_JDN + offset);
    return {
      valid: true,
      year: g.year,
      month: g.month,
      day: g.day,
      rocYear: g.year - 1911,
      usedLeap: useLeap,
      adjustedDay: safeDay
    };
  }

  // =========================================================================
  // 4. 干支四柱、五虎遁、五鼠遁、十神與納音工具
  // =========================================================================
  function getGanZhiFrom60(idx60) {
    const n = ((idx60 % 60) + 60) % 60;
    const stemIdx = n % 10;
    const branchIdx = n % 12;
    return {
      idx60: n,
      stemIdx,
      branchIdx,
      stem: STEMS[stemIdx],
      branch: BRANCHES[branchIdx],
      ganzhi: STEMS[stemIdx] + BRANCHES[branchIdx],
      stemEl: STEM_ELEMENT[stemIdx],
      branchEl: BRANCH_ELEMENT[branchIdx],
      stemYY: STEM_YINYANG[stemIdx],
      branchYY: BRANCH_YINYANG[branchIdx]
    };
  }

  function getGanZhiByIndices(stemIdx, branchIdx) {
    const s = ((stemIdx % 10) + 10) % 10;
    const b = ((branchIdx % 12) + 12) % 12;
    // 解 idx60 ≡ s (mod 10) 且 idx60 ≡ b (mod 12)
    let idx60 = 0;
    for (let k = 0; k < 60; k++) {
      if (k % 10 === s && k % 12 === b) {
        idx60 = k;
        break;
      }
    }
    return getGanZhiFrom60(idx60);
  }

  function getGanZhiNayin(stemIdx, branchIdx) {
    const gz = getGanZhiByIndices(stemIdx, branchIdx);
    const ny = NAYIN_60[gz.idx60];
    const bureauNum = ELEMENT_TO_BUREAU[ny.el];
    return {
      ...ny,
      bureauNum,
      bureauLabel: BUREAU_LABELS[bureauNum]
    };
  }

  function getYearGanZhiNumber(adYear) {
    return getGanZhiFrom60(adYear - 1984);
  }

  // 精準計算八字四柱（含節氣交界、晚子換日規則與完整公式資訊）
  function computeFourPillars(solarYear, solarMonth, solarDay, hourCode) {
    const hasHour = hourCode !== "" && hourCode !== null && hourCode !== undefined;
    const hourOpt = hasHour ? HOUR_OPTIONS.find(h => h.code === String(hourCode)) : null;
    const birthHourFloat = hourOpt ? hourOpt.midHour : 12.0; // 未知時辰以當日正午 12:00 判定節氣

    const birthJdUtc = utc8ToJD(solarYear, solarMonth, solarDay, birthHourFloat);
    const liChun = getJieTermForYear(solarYear, 1); // 該西元年立春
    const isBeforeLiChun = birthJdUtc < liChun.jdUtc;
    const baziYear = isBeforeLiChun ? solarYear - 1 : solarYear;
    const yearPillar = getYearGanZhiNumber(baziYear);

    // 月柱：找出生時間所落節令區間
    const allJie = getSurroundingJieTerms(solarYear);
    let currentJie = allJie[0];
    let nextJie = allJie[allJie.length - 1];
    for (let i = 0; i < allJie.length - 1; i++) {
      if (birthJdUtc >= allJie[i].jdUtc && birthJdUtc < allJie[i + 1].jdUtc) {
        currentJie = allJie[i];
        nextJie = allJie[i + 1];
        break;
      }
    }

    // 五虎遁：甲己丙作首、乙庚戊為頭、丙辛尋庚起、丁壬壬位流、戊癸甲好求
    const wuHuStart = [2, 4, 6, 8, 0][yearPillar.stemIdx % 5];
    const monthBranchIdx = currentJie.branchIdx;
    const monthOffsetFromYin = (monthBranchIdx - 2 + 12) % 12; // 寅=0..丑=11
    const monthStemIdx = (wuHuStart + monthOffsetFromYin) % 10;
    const monthPillar = getGanZhiByIndices(monthStemIdx, monthBranchIdx);

    // 日柱：儒略日公式 (JDN + 49) mod 60（2000-01-01 = JDN 2451545 = 戊午(54)）
    // 晚子時 (23:00–23:59) 依台灣命理通用換日規則，日柱進隔日
    const baseJdn = gregorianToJDN(solarYear, solarMonth, solarDay);
    const isLateZi = Boolean(hourOpt && hourOpt.isLateZi);
    const effectiveJdn = isLateZi ? baseJdn + 1 : baseJdn;
    const dayPillar = getGanZhiFrom60(effectiveJdn + 49);

    // 時柱：五鼠遁（甲己還加甲、乙庚丙作初、丙辛從戊起、丁壬庚子居、戊癸何方發・壬子是真途）
    let hourPillar = null;
    if (hourOpt) {
      const wuShuStart = [0, 2, 4, 6, 8][dayPillar.stemIdx % 5];
      const hourBranchIdx = hourOpt.branchIdx;
      const hourStemIdx = (wuShuStart + hourBranchIdx) % 10;
      hourPillar = getGanZhiByIndices(hourStemIdx, hourBranchIdx);
    }

    return {
      solarYear,
      solarMonth,
      solarDay,
      baziYear,
      birthJdUtc,
      hasHour: Boolean(hourOpt),
      hourOpt,
      isLateZi,
      isBeforeLiChun,
      liChun,
      currentJie,
      nextJie,
      yearPillar,
      monthPillar,
      dayPillar,
      hourPillar,
      formulas: {
        yearRule: isBeforeLiChun
          ? `生於立春（${liChun.formatted}）之前，年柱歸屬前一年（西元 ${baziYear} 年）→ ${yearPillar.ganzhi}`
          : `生於立春（${liChun.formatted}）之後，年柱取當年（西元 ${baziYear} 年）→ ${yearPillar.ganzhi}`,
        monthRule: `落於「${currentJie.name}（${currentJie.formatted}）～${nextJie.name}（${nextJie.formatted}）」區間為${BRANCHES[monthBranchIdx]}月；五虎遁：${yearPillar.stem}年起${STEMS[wuHuStart]}寅，順推至${monthPillar.ganzhi}`,
        dayRule: isLateZi
          ? `儒略日 JDN=${baseJdn}，因晚子時（23:00–23:59）子時換日 +1（有效 JDN=${effectiveJdn}），(JDN + 49) mod 60 = ${dayPillar.idx60} → ${dayPillar.ganzhi}日`
          : `儒略日 JDN=${effectiveJdn}，(JDN + 49) mod 60 = ${dayPillar.idx60} → ${dayPillar.ganzhi}日`,
        hourRule: hourOpt
          ? `五鼠遁：${dayPillar.stem}日起${STEMS[[0, 2, 4, 6, 8][dayPillar.stemIdx % 5]]}子，順推至${hourOpt.shortLabel} → ${hourPillar.ganzhi}`
          : "未填出生時辰（僅排年、月、日三柱）"
      }
    };
  }

  // 十神判定（以日主天干比對目標五行＋陰陽）
  function getTenGodInfo(dayStemIdx, targetEl, targetYY) {
    const dmEl = STEM_ELEMENT[dayStemIdx];
    const dmYY = STEM_YINYANG[dayStemIdx];
    const sameYY = dmYY === targetYY;

    if (targetEl === dmEl) {
      return { name: sameYY ? "比肩" : "劫財", short: sameYY ? "比" : "劫", group: "比劫" };
    }
    if (ELEMENT_GEN[dmEl] === targetEl) {
      return { name: sameYY ? "食神" : "傷官", short: sameYY ? "食" : "傷", group: "食傷" };
    }
    if (ELEMENT_CTRL[dmEl] === targetEl) {
      return { name: sameYY ? "偏財" : "正財", short: sameYY ? "才" : "財", group: "財星" };
    }
    if (ELEMENT_CTRL[targetEl] === dmEl) {
      return { name: sameYY ? "七殺" : "正官", short: sameYY ? "殺" : "官", group: "官殺" };
    }
    return { name: sameYY ? "偏印" : "正印", short: sameYY ? "卩" : "印", group: "印星" };
  }

  function getTenGodGroupByElement(dayEl, targetEl) {
    if (targetEl === dayEl) return "比劫";
    if (ELEMENT_GEN[dayEl] === targetEl) return "食傷";
    if (ELEMENT_CTRL[dayEl] === targetEl) return "財星";
    if (ELEMENT_CTRL[targetEl] === dayEl) return "官殺";
    return "印星";
  }

  global.XuCalendar = {
    STEMS,
    BRANCHES,
    ZODIACS,
    STEM_ELEMENT,
    STEM_YINYANG,
    BRANCH_ELEMENT,
    BRANCH_YINYANG,
    ELEMENTS,
    ELEMENT_GEN,
    ELEMENT_CTRL,
    HOUR_OPTIONS,
    NAYIN_60,
    ELEMENT_TO_BUREAU,
    BUREAU_LABELS,
    LUNAR_MONTH_NAMES,
    LUNAR_DAY_NAMES,
    JIE_DEFS,
    isLeapSolarYear,
    getDaysInSolarMonth,
    gregorianToJDN,
    jdnToGregorian,
    utc8ToJD,
    jdToUtc8Parts,
    apparentSolarLongitude,
    getJieTermForYear,
    getSurroundingJieTerms,
    getLunarLeapMonth,
    getLunarLeapDays,
    getLunarMonthDays,
    getLunarYearDays,
    solarToLunar,
    lunarToSolar,
    getGanZhiFrom60,
    getGanZhiByIndices,
    getGanZhiNayin,
    getYearGanZhiNumber,
    computeFourPillars,
    getTenGodInfo,
    getTenGodGroupByElement
  };
})(window);
