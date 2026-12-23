/**
 * ============================================================================
 * 序・五行派八字 ＆ 北派紫微斗數 互動介面渲染模組
 * ============================================================================
 * 與 index.html 共用基本資料（姓名、國曆/農曆年月日、時辰、性別、基準年），
 * 提供三盤分頁切換、大運/流月疊盤、北派點擊飛星互動與可展開運算公式面板。
 */
(function (global) {
  "use strict";

  const Cal = global.XuCalendar;
  const BaZi = global.XuBaZiWuxing;
  const ZiWei = global.XuZiWeiNorth;

  // UI 互動狀態
  const viewState = {
    activeTab: "name", // "name" | "bazi" | "ziwei"
    baziSelectedDaYunStep: null,
    baziSelectedFlowMonth: 0,
    ziweiVariantId: "qintian",
    ziweiLeapRule: "split",
    ziweiSelectedFlyBranch: null,
    baziFormulaOpen: false,
    ziweiFormulaOpen: false
  };

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function elClass(el) {
    return el ? `el-${el}` : "el-empty";
  }

  function sihuaBadgeClass(type) {
    if (type === "祿") return "sh-lu";
    if (type === "權") return "sh-quan";
    if (type === "科") return "sh-ke";
    if (type === "忌") return "sh-ji";
    return "";
  }

  // 解析目前輸入欄位的完整出生資料（支援國曆與農曆、自動辨識西元/民國年）
  function resolveBirthInputContext() {
    const calType = (document.getElementById("calendarTypeInput") && document.getElementById("calendarTypeInput").value) || "solar";
    const rawYearStr = (document.getElementById("rocYearInput") && document.getElementById("rocYearInput").value.trim()) || "";
    const rawMonthStr = (document.getElementById("birthMonthInput") && document.getElementById("birthMonthInput").value.trim()) || "";
    const rawDayStr = (document.getElementById("birthDayInput") && document.getElementById("birthDayInput").value.trim()) || "";
    const isLeapChecked = Boolean(document.getElementById("birthLeapInput") && document.getElementById("birthLeapInput").checked);
    const hourCode = (document.getElementById("birthHourSelect") && document.getElementById("birthHourSelect").value) || "";
    const gender = (document.getElementById("genderInput") && document.getElementById("genderInput").value) || "";

    const parsedYear = rawYearStr !== "" ? parseInt(rawYearStr, 10) : NaN;
    const parsedMonth = rawMonthStr !== "" ? parseInt(rawMonthStr, 10) : NaN;
    const parsedDay = rawDayStr !== "" ? parseInt(rawDayStr, 10) : NaN;

    const hasYear = !isNaN(parsedYear) && parsedYear !== 0;
    // 自動相容西元 4 位數（>=1900）與民國年
    const rocYear = hasYear ? (parsedYear >= 1900 ? parsedYear - 1911 : parsedYear) : null;
    const adYear = hasYear ? rocYear + 1911 : null;

    const hasMonthDay =
      hasYear &&
      !isNaN(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12 &&
      !isNaN(parsedDay) && parsedDay >= 1 && parsedDay <= 31;

    if (!hasYear) {
      return {
        calType, hasYear: false, hasMonthDay: false, validDate: false,
        rocYear: null, adYear: null, hourCode, gender, isLeapChecked,
        previewText: "輸入民國年／月／日可同步排盤（八字・紫微）"
      };
    }

    if (adYear < 1900 || adYear > 2100) {
      return {
        calType, hasYear: true, hasMonthDay: false, validDate: false,
        rocYear, adYear, hourCode, gender, isLeapChecked,
        error: "八字與紫微萬年曆支援西元 1900–2100 年（民國 -11～189 年）",
        previewText: `西元 ${adYear} 年（超出 1900–2100 排盤範圍）`
      };
    }

    if (!hasMonthDay) {
      const yGz = Cal.getYearGanZhiNumber(adYear);
      return {
        calType, hasYear: true, hasMonthDay: false, validDate: false,
        rocYear, adYear, hourCode, gender, isLeapChecked,
        previewText: `西元 ${adYear} 年（${yGz.ganzhi}年・肖${Cal.ZODIACS[yGz.branchIdx]}）｜補填月／日即可排八字與紫微`
      };
    }

    let solarYear, solarMonth, solarDay, lunarInfo;
    if (calType === "lunar") {
      const leapOfYear = Cal.getLunarLeapMonth(adYear);
      const useLeap = Boolean(isLeapChecked && leapOfYear === parsedMonth);
      const maxD = Cal.getLunarMonthDays(adYear, parsedMonth, useLeap);
      const clampedDay = Math.min(parsedDay, maxD);
      const converted = Cal.lunarToSolar(adYear, parsedMonth, clampedDay, useLeap);
      if (!converted.valid) {
        return {
          calType, hasYear: true, hasMonthDay: true, validDate: false,
          rocYear, adYear, hourCode, gender, isLeapChecked,
          error: converted.error,
          previewText: converted.error
        };
      }
      solarYear = converted.year;
      solarMonth = converted.month;
      solarDay = converted.day;
      lunarInfo = Cal.solarToLunar(solarYear, solarMonth, solarDay);
    } else {
      const maxSolarD = Cal.getDaysInSolarMonth(adYear, parsedMonth);
      solarYear = adYear;
      solarMonth = parsedMonth;
      solarDay = Math.min(parsedDay, maxSolarD);
      lunarInfo = Cal.solarToLunar(solarYear, solarMonth, solarDay);
      if (!lunarInfo.valid) {
        return {
          calType, hasYear: true, hasMonthDay: true, validDate: false,
          rocYear, adYear, hourCode, gender, isLeapChecked,
          error: lunarInfo.error,
          previewText: lunarInfo.error
        };
      }
    }

    const hourOpt = hourCode !== "" ? Cal.HOUR_OPTIONS.find(h => h.code === String(hourCode)) : null;
    const hourStr = hourOpt ? `・${hourOpt.shortLabel}` : "";
    const genderStr = gender === "M" ? "・男" : gender === "F" ? "・女" : "";
    const previewText =
      calType === "lunar"
        ? `國曆 ${solarYear}/${solarMonth}/${solarDay}｜農曆 ${lunarInfo.formatted}（肖${lunarInfo.zodiac}）${hourStr}${genderStr}`
        : `西元 ${solarYear}/${solarMonth}/${solarDay}｜農曆 ${lunarInfo.formatted}（肖${lunarInfo.zodiac}）${hourStr}${genderStr}`;

    return {
      calType,
      hasYear: true,
      hasMonthDay: true,
      validDate: true,
      rocYear,
      adYear,
      solarYear,
      solarMonth,
      solarDay,
      inputMonth: parsedMonth,
      inputDay: parsedDay,
      isLeapChecked,
      lunarInfo,
      hourCode,
      hourOpt,
      gender,
      previewText
    };
  }

  // 更新輸入區農國曆對照提示與閏月勾選狀態
  function updateBirthPreviewUI(ctx) {
    const previewEl = document.getElementById("birthDateSyncPreview");
    if (previewEl) {
      previewEl.textContent = ctx.previewText;
    }

    const leapWrap = document.getElementById("birthLeapWrap");
    const leapInput = document.getElementById("birthLeapInput");
    const leapLabel = document.getElementById("birthLeapLabel");
    if (leapWrap && leapInput && leapLabel) {
      if (ctx.calType === "lunar") {
        leapWrap.classList.remove("hidden");
        const leapM = (ctx.adYear && ctx.adYear >= 1900 && ctx.adYear <= 2100)
          ? Cal.getLunarLeapMonth(ctx.adYear)
          : 0;
        if (leapM > 0) {
          leapInput.disabled = false;
          leapLabel.textContent = `閏月（該年閏${leapM}月）`;
        } else {
          leapInput.checked = false;
          leapInput.disabled = true;
          leapLabel.textContent = ctx.hasYear ? "該年無閏月" : "閏月";
        }
      } else {
        leapWrap.classList.add("hidden");
      }
    }
  }

  // =========================================================================
  // 渲染 1：五行派八字排盤與生剋流通公式
  // =========================================================================
  function renderFlowCardHTML(title, flow, isCombined) {
    const isStem = flow.kind === "stem";
    const combineHtml = flow.combinesFound.length > 0
      ? flow.combinesFound.map(c => `<div class="wx-step-line"><span class="wx-tag wx-tag-combine">合</span>${esc(c.desc)}</div>`).join("")
      : `<div class="wx-step-line wx-muted"><span class="wx-tag wx-tag-none">合</span>無${isStem ? "五合" : "六合"}合絆</div>`;

    const chainHtml = flow.chainStrings.length > 0
      ? flow.chainStrings.map(ch => `<div class="wx-step-line"><span class="wx-tag wx-tag-gen">生</span><strong>${esc(ch)}</strong></div>`).join("")
      : `<div class="wx-step-line wx-muted"><span class="wx-tag wx-tag-none">生</span>剩餘五行皆已合絆，無相生流通</div>`;

    const ctrlHtml = flow.controls.length > 0
      ? flow.controls.map(c =>
          c.bridged
            ? `<div class="wx-step-line"><span class="wx-tag wx-tag-bridge">通關</span>${esc(c.desc)}</div>`
            : `<div class="wx-step-line wx-danger-text"><span class="wx-tag wx-tag-ctrl">剋</span><strong>${esc(c.desc)}</strong></div>`
        ).join("")
      : `<div class="wx-step-line wx-muted"><span class="wx-tag wx-tag-safe">剋</span>無直接相剋受傷</div>`;

    const clashHtml = (!isStem && flow.clashesFound.length > 0)
      ? `<div class="wx-step-line wx-muted" style="font-size:10px;"><span class="wx-tag wx-tag-none">沖</span>輔助觀察：${esc(flow.clashesFound.join("、"))}</div>`
      : "";

    return `
      <div class="wx-flow-box${isCombined ? " wx-flow-combined" : ""}">
        <div class="wx-flow-head">
          <span>${esc(title)}</span>
          <span class="wx-count-row">
            ${Cal.ELEMENTS.map(el => {
              const cnt = flow.counts[el] || 0;
              const hurt = Boolean(flow.injuredEls[el]);
              return `<span class="wx-mini-pill ${cnt > 0 ? elClass(el) : "wx-mini-zero"}${hurt ? " wx-mini-hurt" : ""}">${el}${cnt}${hurt ? "✕" : ""}</span>`;
            }).join("")}
          </span>
        </div>
        <div class="wx-steps">
          ${combineHtml}
          ${chainHtml}
          ${ctrlHtml}
          ${clashHtml}
        </div>
      </div>
    `;
  }

  function renderBaZiBoard(ctx, baseRocYear) {
    const container = document.getElementById("baziBoardContent");
    if (!container) return;

    if (!ctx.validDate) {
      container.innerHTML = `
        <div class="empty-chart-guide">
          <div class="empty-chart-icon">☯️</div>
          <div class="empty-chart-title">五行派八字排盤・待輸入生辰</div>
          <div class="empty-chart-desc">
            ${ctx.error ? `<span style="color:#9e2a22; font-weight:800;">${esc(ctx.error)}</span><br/>` : ""}
            請於上方補填 <strong>出生民國年、月、日</strong>（建議同步選擇<strong>時辰</strong>與<strong>性別</strong>以展開時柱與大運），系統將即時計算精準節氣四柱、天干地支分論流通與十神增減公式。
          </div>
        </div>
      `;
      return;
    }

    const res = BaZi.analyzeBaZi({
      solarYear: ctx.solarYear,
      solarMonth: ctx.solarMonth,
      solarDay: ctx.solarDay,
      hourCode: ctx.hourCode,
      gender: ctx.gender,
      baseRocYear,
      selectedDaYunStep: viewState.baziSelectedDaYunStep,
      selectedFlowMonthOrder: viewState.baziSelectedFlowMonth
    });

    const dmStatus = res.combinedStemFlow.dayMasterStatus;
    const dmBannerClass =
      dmStatus.level === "danger" ? "dm-banner-danger" :
      dmStatus.level === "warn" ? "dm-banner-warn" : "dm-banner-safe";

    // 四柱卡片 HTML
    const pillarsHtml = res.pillars.map(col => {
      if (col.empty) {
        return `
          <div class="bz-pillar bz-pillar-empty">
            <div class="bz-col-title">${col.label}</div>
            <div class="bz-tg-tag">未選時辰</div>
            <div class="bz-gz-box el-empty">—</div>
            <div class="bz-gz-box el-empty">—</div>
            <div class="bz-tg-sub">可補選</div>
          </div>
        `;
      }
      const p = col.pillar;
      return `
        <div class="bz-pillar${col.isDay ? " bz-pillar-day" : ""}">
          <div class="bz-col-title">${col.label}</div>
          <div class="bz-tg-tag${col.isDay ? " bz-tg-dm" : ""}">${esc(col.stemTenGod)}</div>
          <div class="bz-gz-box ${elClass(p.stemEl)}">
            <span class="bz-char font-serif-tc">${p.stem}</span>
            <span class="bz-el-mini">${p.stemEl}</span>
          </div>
          <div class="bz-gz-box ${elClass(p.branchEl)}">
            <span class="bz-char font-serif-tc">${p.branch}</span>
            <span class="bz-el-mini">${p.branchEl}</span>
          </div>
          <div class="bz-tg-sub">${esc(col.branchTenGod)}</div>
        </div>
      `;
    }).join("");

    // 歲運疊加柱（大運 + 流年 + 可選流月）
    const activeDy = res.activeDaYun;
    const flowY = res.flowYearPillar;
    const flowM = res.flowMonthPillar;
    const dayStemIdx = res.fourPillars.dayPillar.stemIdx;

    function buildFortunePillar(label, gz, emptyText) {
      if (!gz) {
        return `
          <div class="bz-pillar bz-pillar-fortune bz-pillar-empty">
            <div class="bz-col-title">${esc(label)}</div>
            <div class="bz-tg-tag">${esc(emptyText)}</div>
            <div class="bz-gz-box el-empty">—</div>
            <div class="bz-gz-box el-empty">—</div>
            <div class="bz-tg-sub">—</div>
          </div>
        `;
      }
      const sTg = Cal.getTenGodInfo(dayStemIdx, gz.stemEl, gz.stemYY).name;
      const bTg = Cal.getTenGodInfo(dayStemIdx, gz.branchEl, gz.branchYY).name;
      return `
        <div class="bz-pillar bz-pillar-fortune">
          <div class="bz-col-title">${esc(label)}</div>
          <div class="bz-tg-tag">${esc(sTg)}</div>
          <div class="bz-gz-box ${elClass(gz.stemEl)}">
            <span class="bz-char font-serif-tc">${gz.stem}</span>
            <span class="bz-el-mini">${gz.stemEl}</span>
          </div>
          <div class="bz-gz-box ${elClass(gz.branchEl)}">
            <span class="bz-char font-serif-tc">${gz.branch}</span>
            <span class="bz-el-mini">${gz.branchEl}</span>
          </div>
          <div class="bz-tg-sub">${esc(bTg)}</div>
        </div>
      `;
    }

    // 大運選擇條
    const daYunBarHtml = res.daYun.available
      ? `
        <div class="bz-section-bar">
          <span class="bz-sub-title">大運切換（${esc(res.daYun.directionLabel)}）</span>
          ${viewState.baziSelectedDaYunStep ? `<button type="button" class="chip-btn" onclick="window.XuChartViews.resetBaZiDaYun()">對齊流年</button>` : ""}
        </div>
        <div class="dayun-scroll">
          ${res.daYun.list.map(dy => {
            const isActive = activeDy && activeDy.step === dy.step;
            return `
              <button type="button" class="dayun-chip${isActive ? " active" : ""}" onclick="window.XuChartViews.selectBaZiDaYun(${dy.step})">
                <div class="dayun-age">${dy.ageStart}–${dy.ageEnd}歲</div>
                <div class="dayun-gz font-serif-tc">
                  <span class="dy-dot ${elClass(dy.stemEl)}">${dy.stem}</span><span class="dy-dot ${elClass(dy.branchEl)}">${dy.branch}</span>
                </div>
                <div class="dayun-yr">民${dy.rocYearStart}起</div>
              </button>
            `;
          }).join("")}
        </div>
      `
      : `<div class="bz-hint-box">💡 ${esc(res.daYun.directionLabel)}</div>`;

    // 流月選擇列
    const flowMonthOptionsHtml = [
      `<option value="0"${!viewState.baziSelectedFlowMonth ? " selected" : ""}>不疊流月（僅看本命＋大運＋流年）</option>`,
      ...res.flowMonths.map(m =>
        `<option value="${m.order}"${Number(viewState.baziSelectedFlowMonth) === m.order ? " selected" : ""}>${esc(m.label)}：${m.ganzhi}（${m.stemEl}/${m.branchEl}）</option>`
      )
    ].join("");

    // 十神增減比較表
    const deltaRowsHtml = res.stemDelta.map((sRow, idx) => {
      const bRow = res.branchDelta[idx];
      return `
        <tr>
          <td class="tg-name-cell">
            <strong>${sRow.group}</strong>
            <span class="wx-mini-pill ${elClass(sRow.el)}">${sRow.el}</span>
          </td>
          <td class="delta-cell delta-${sRow.status}">
            <div class="delta-sym">${sRow.symbol}</div>
            <div class="delta-note">${esc(sRow.note)}</div>
          </td>
          <td class="delta-cell delta-${bRow.status}">
            <div class="delta-sym">${bRow.symbol}</div>
            <div class="delta-note">${esc(bRow.note)}</div>
          </td>
        </tr>
      `;
    }).join("");

    const fortuneLabelSuffix = flowM ? `大運＋流年＋${flowM.ganzhi}流月` : (activeDy ? "大運＋流年" : "流年");

    container.innerHTML = `
      <!-- 頂端摘要與基準年微調 -->
      <div class="chart-top-bar">
        <div>
          <div class="chart-main-label">
            日主 <span class="wx-mini-pill ${elClass(res.dayMaster.el)}" style="font-size:12px; padding:1px 6px;">${res.dayMaster.stem}${res.dayMaster.el}（${res.dayMaster.yy}${res.dayMaster.el}）</span>
          </div>
          <div class="chart-sub-label">
            國曆 ${ctx.solarYear}/${ctx.solarMonth}/${ctx.solarDay}${ctx.hourOpt ? " " + ctx.hourOpt.shortLabel : "（未知時辰）"}・農曆 ${esc(ctx.lunarInfo.formatted)}
          </div>
        </div>
        <div class="year-stepper-pill">
          <button type="button" onclick="window.XuChartViews.shiftBaseYear(-1)" title="前一年">◀</button>
          <span>民${res.flowRocYear} ${flowY.ganzhi}</span>
          <button type="button" onclick="window.XuChartViews.shiftBaseYear(1)" title="後一年">▶</button>
        </div>
      </div>

      <!-- 五行派關鍵警示：日主受剋狀態條 -->
      <div class="dm-status-banner ${dmBannerClass}">
        <div class="dm-status-title">${esc(dmStatus.title)}</div>
        <div class="dm-status-desc">${esc(dmStatus.desc)}</div>
      </div>

      <!-- 本命四柱 ＋ 歲運疊盤 -->
      <div class="bz-grid-wrap">
        <div class="bz-group-box">
          <div class="bz-group-caption">本命盤（右至左：年 → 月 → 日 → 時）</div>
          <div class="bz-pillars-4">${pillarsHtml}</div>
        </div>
        <div class="bz-group-box bz-group-fortune">
          <div class="bz-group-caption">歲運疊盤（${esc(fortuneLabelSuffix)}）</div>
          <div class="bz-pillars-3">
            ${buildFortunePillar(activeDy ? `大運 ${activeDy.ageStart}歲` : "大運", activeDy, res.daYun.available ? "未上運" : "選性別")}
            ${buildFortunePillar(`流年 民${res.flowRocYear}`, flowY, "")}
            ${buildFortunePillar(flowM ? `流月 ${flowM.label.slice(0, 2)}` : "流月", flowM, "未疊加")}
          </div>
        </div>
      </div>

      <!-- 互動大運列與流月選單 -->
      ${daYunBarHtml}
      <div class="flow-month-row">
        <label for="baziFlowMonthSelect">疊加流月：</label>
        <select id="baziFlowMonthSelect" onchange="window.XuChartViews.selectBaZiFlowMonth(this.value)">
          ${flowMonthOptionsHtml}
        </select>
      </div>

      <!-- 五行派核心：天干／地支分論流通步驟 -->
      <div class="wx-section-head">⚡ 五行派・天干地支分論流通（先合 → 再生 → 後剋）</div>
      <div class="wx-dual-col">
        ${renderFlowCardHTML("本命・天干", res.natalStemFlow, false)}
        ${renderFlowCardHTML("歲運疊盤・天干", res.combinedStemFlow, true)}
      </div>
      <div class="wx-dual-col">
        ${renderFlowCardHTML("本命・地支", res.natalBranchFlow, false)}
        ${renderFlowCardHTML("歲運疊盤・地支", res.combinedBranchFlow, true)}
      </div>

      <!-- 十神強弱增減對照表 -->
      <div class="wx-section-head">📊 本命 vs 歲運・十神增減對照（天干／地支分論）</div>
      <table class="delta-table">
        <thead>
          <tr>
            <th>十神（五行）</th>
            <th>天干變化（外在表象）</th>
            <th>地支變化（內在實質）</th>
          </tr>
        </thead>
        <tbody>
          ${deltaRowsHtml}
        </tbody>
      </table>

      <!-- 可折疊：五行派八字運算公式面板 -->
      <details class="formula-details"${viewState.baziFormulaOpen ? " open" : ""} ontoggle="window.XuChartViews.setFormulaOpen('bazi', this.open)">
        <summary>📐 展開檢視：五行派八字運算公式與推導過程</summary>
        <div class="formula-body">
          <div class="formula-item">
            <strong>1. 四柱推算公式（精準節氣 UTC+8）</strong>
            <ul>
              <li><strong>年柱：</strong>${esc(res.fourPillars.formulas.yearRule)}</li>
              <li><strong>月柱：</strong>${esc(res.fourPillars.formulas.monthRule)}</li>
              <li><strong>日柱：</strong>${esc(res.fourPillars.formulas.dayRule)}</li>
              <li><strong>時柱：</strong>${esc(res.fourPillars.formulas.hourRule)}</li>
            </ul>
          </div>
          <div class="formula-item">
            <strong>2. 大運起運公式</strong>
            <p>${esc(res.daYun.formula)}</p>
          </div>
          <div class="formula-item">
            <strong>3. 五行派三大核心運算公理</strong>
            <ul>
              <li><strong>天干地支分論：</strong>天干只與天干作用、地支只與地支作用（不論地支藏干、不看身強身弱格局）。</li>
              <li><strong>先合 → 再生 → 後剋：</strong>
                天干五合（甲己、乙庚、丙辛、丁壬、戊癸）與地支六合（子丑、寅亥、卯戌、辰酉、巳申、午未）優先合絆消去；
                剩餘五行依 <code>木→火→土→金→水→木</code> 連續相生；最後依 <code>木剋土、土剋水、水剋火、火剋金、金剋木</code> 判受剋。
              </li>
              <li><strong>通關與日主受剋公式：</strong>
                若 <code>A 剋 C</code> 但存活五行中存在 <code>B（A生B、B生C）</code>，則 <code>A→B→C</code> 通關成功不論受傷。
                天干日主不主動剋人，但當「官殺」存活且缺「印星」通關、亦無「食傷」制化時，判定 <code>日主受剋</code>。
              </li>
            </ul>
          </div>
        </div>
      </details>
    `;
  }

  // =========================================================================
  // 渲染 2：北派紫微斗數 12 宮命盤與飛星自化互動
  // =========================================================================
  function renderSiHuaRowHTML(title, stem, sihuaList, extraNote) {
    return `
      <div class="zw-sh-row">
        <div class="zw-sh-title">${esc(title)} <span class="zw-sh-stem">${esc(stem)}干</span></div>
        <div class="zw-sh-pills">
          ${sihuaList.map(item =>
            `<span class="zw-sh-item"><span class="sh-badge ${sihuaBadgeClass(item.type)}">${item.type}</span>${esc(item.star)}</span>`
          ).join("")}
        </div>
        ${extraNote ? `<div class="zw-sh-extra">${esc(extraNote)}</div>` : ""}
      </div>
    `;
  }

  function renderZiWeiBoard(ctx, baseRocYear) {
    const container = document.getElementById("ziweiBoardContent");
    if (!container) return;

    if (!ctx.validDate) {
      container.innerHTML = `
        <div class="empty-chart-guide">
          <div class="empty-chart-icon">✨</div>
          <div class="empty-chart-title">北派紫微斗數排盤・待輸入生辰</div>
          <div class="empty-chart-desc">
            ${ctx.error ? `<span style="color:#9e2a22; font-weight:800;">${esc(ctx.error)}</span><br/>` : ""}
            請於上方補填 <strong>出生民國年、月、日</strong>，並選擇<strong>出生時辰</strong>與<strong>性別</strong>，系統將即時換算農曆、安 12 宮與 18 飛星、標記來因宮、離心／向心自化與點擊飛星四化。
          </div>
        </div>
      `;
      return;
    }

    const zw = ZiWei.analyzeZiWei({
      solarYear: ctx.solarYear,
      solarMonth: ctx.solarMonth,
      solarDay: ctx.solarDay,
      hourCode: ctx.hourCode,
      gender: ctx.gender,
      baseRocYear,
      variantId: viewState.ziweiVariantId,
      leapRule: viewState.ziweiLeapRule,
      selectedFlyBranch: viewState.ziweiSelectedFlyBranch
    });

    if (!zw.valid) {
      container.innerHTML = `<div class="empty-chart-guide"><div class="empty-chart-desc" style="color:#9e2a22;">${esc(zw.error)}</div></div>`;
      return;
    }

    const variantOptionsHtml = Object.values(ZiWei.SIHUA_VARIANTS).map(v =>
      `<option value="${v.id}"${v.id === viewState.ziweiVariantId ? " selected" : ""}>${esc(v.name)}</option>`
    ).join("");

    const leapOptionsHtml = [
      { id: "split",   label: "閏月中分（≤15本月 / ≥16下月）" },
      { id: "current", label: "閏月一律作本月" },
      { id: "next",    label: "閏月一律作下月" }
    ].map(r => `<option value="${r.id}"${r.id === viewState.ziweiLeapRule ? " selected" : ""}>${esc(r.label)}</option>`).join("");

    // 若尚未選時辰：顯示生年四化簡盤與提示
    if (!zw.hasFullChart) {
      container.innerHTML = `
        <div class="chart-top-bar">
          <div>
            <div class="chart-main-label">農曆 ${esc(zw.lunar.formatted)}（肖${zw.lunar.zodiac}）</div>
            <div class="chart-sub-label">紫微以農曆正月初一換年干支・虛歲 ${zw.virtualAge} 歲</div>
          </div>
          <div class="year-stepper-pill">
            <button type="button" onclick="window.XuChartViews.shiftBaseYear(-1)">◀</button>
            <span>民${zw.flowRocYear} ${zw.flowYearGZ.ganzhi}</span>
            <button type="button" onclick="window.XuChartViews.shiftBaseYear(1)">▶</button>
          </div>
        </div>
        <div class="zw-settings-row">
          <select onchange="window.XuChartViews.setZiWeiVariant(this.value)">${variantOptionsHtml}</select>
        </div>
        <div class="zw-sh-stack">
          ${renderSiHuaRowHTML("生年四化", zw.yearStem, zw.yearSiHua)}
          ${renderSiHuaRowHTML(`流年四化（民${zw.flowRocYear}）`, zw.flowYearGZ.stem, zw.flowSiHua)}
        </div>
        <div class="bz-hint-box" style="margin-top:10px;">
          ⏰ <strong>尚缺「出生時辰」</strong>：紫微斗數安命宮、身宮、十二宮星曜、自化與宮干飛星必須依據出生時辰（子～亥）。請於上方「出生時辰」下拉選單補選，即可立即展開完整北派 12 宮命盤！
        </div>
      `;
      return;
    }

    // 準備當前飛星落宮對照 Map（branchIdx -> [{ type, star, relation }]）
    const flyLandingMap = {};
    const activeFly = zw.activeFlying;
    if (activeFly) {
      activeFly.flights.forEach(f => {
        if (f.targetBranchIdx >= 0) {
          if (!flyLandingMap[f.targetBranchIdx]) flyLandingMap[f.targetBranchIdx] = [];
          flyLandingMap[f.targetBranchIdx].push(f);
        }
      });
    }

    // 繪製 4×4 方形命盤（中央 2×2 合併為中宮）
    let gridHtml = "";
    let centerRendered = false;
    ZiWei.GRID_BRANCH_ORDER.forEach(bIdx => {
      if (bIdx === -1) {
        if (!centerRendered) {
          centerRendered = true;
          gridHtml += `
            <div class="zw-center-box">
              <div class="zw-center-brand font-serif-tc">北派飛星命盤</div>
              <div class="zw-center-meta">
                <div><strong>${esc(zw.bureauLabel)}</strong>｜${ctx.gender === "M" ? "男命" : ctx.gender === "F" ? "女命" : "未選性別"}・${zw.virtualAge}歲</div>
                <div>農曆 ${esc(zw.lunar.formatted)}</div>
                <div>命在<strong>${zw.mingPalace.ganzhi}</strong>・身在<strong>${zw.shenPalace.name}</strong></div>
                <div>來因宮：<strong style="color:#9e2a22;">${zw.laiYinPalace ? `${zw.laiYinPalace.name}(${zw.laiYinPalace.ganzhi})` : "—"}</strong></div>
                ${zw.currentDaXianPalace ? `<div>現行大限：<strong>${zw.currentDaXianPalace.name}(${zw.currentDaXianPalace.daXianRange})</strong></div>` : ""}
                <div>流年太歲：<strong>${zw.flowYearPalace.name}(${zw.flowYearGZ.ganzhi})</strong></div>
              </div>
              <div class="zw-center-fly-tip">
                ⚡ 點擊任一宮即飛星<br/>
                目前發射：<strong>${esc(activeFly.fromPalaceName)}（${activeFly.fromStem}${activeFly.fromBranch}）</strong>
              </div>
            </div>
          `;
        }
        return;
      }

      const p = zw.palaces[bIdx];
      const isFlySource = activeFly && activeFly.fromBranchIdx === bIdx;
      const landedFlights = flyLandingMap[bIdx] || [];
      const isFlyTarget = landedFlights.length > 0;

      const majorHtml = p.majorStars.map(s =>
        `<span class="zw-star-major">${esc(s.name)}${s.birthSiHua ? `<i class="sh-dot ${sihuaBadgeClass(s.birthSiHua)}">${s.birthSiHua}</i>` : ""}</span>`
      ).join("");

      const assistHtml = p.assistStars.map(s =>
        `<span class="zw-star-assist">${esc(s.name)}${s.birthSiHua ? `<i class="sh-dot ${sihuaBadgeClass(s.birthSiHua)}">${s.birthSiHua}</i>` : ""}</span>`
      ).join("");

      const minorHtml = p.minorStars.length > 0
        ? `<div class="zw-stars-minor">${p.minorStars.map(esc).join(" ")}</div>`
        : "";

      const selfBadgesHtml = [
        ...p.selfOut.map(x => `<span class="zw-self-tag zw-self-out" title="離心自化${x.type}（${x.star}）">↑${x.type}</span>`),
        ...p.selfIn.map(x => `<span class="zw-self-tag zw-self-in" title="向心自化${x.type}（${x.star}入對宮${x.targetPalace}）">↓${x.type}</span>`)
      ].join("");

      const flyBadgesHtml = landedFlights.map(f =>
        `<span class="zw-fly-land ${sihuaBadgeClass(f.type)}">飛${f.type}</span>`
      ).join("");

      const specialTags = [
        p.isLaiYin ? `<span class="zw-mini-flag flag-laiyin">來因</span>` : "",
        p.isShen ? `<span class="zw-mini-flag flag-shen">身</span>` : "",
        p.isCurrentDaXian ? `<span class="zw-mini-flag flag-daxian">大命</span>` : "",
        p.isCurrentFlowYear ? `<span class="zw-mini-flag flag-flow">流命</span>` : ""
      ].filter(Boolean).join("");

      gridHtml += `
        <div class="zw-cell${p.isMing ? " is-ming" : ""}${isFlySource ? " is-fly-src" : ""}${isFlyTarget ? " is-fly-target" : ""}" onclick="window.XuChartViews.selectZiWeiFlyPalace(${bIdx})">
          <div class="zw-cell-top">
            <div class="zw-stars-main">
              ${majorHtml || `<span class="zw-empty-palace">空宮</span>`}
              ${assistHtml}
            </div>
            ${selfBadgesHtml ? `<div class="zw-self-row">${selfBadgesHtml}</div>` : ""}
            ${minorHtml}
          </div>
          ${flyBadgesHtml ? `<div class="zw-fly-row">${flyBadgesHtml}</div>` : ""}
          <div class="zw-cell-foot">
            <div class="zw-foot-left">
              <span class="zw-gz-tag">${p.ganzhi}</span>
              ${p.daXianRange ? `<span class="zw-dx-age">${p.daXianRange}</span>` : ""}
            </div>
            <div class="zw-foot-right">
              ${specialTags}
              <span class="zw-palace-name">${p.name}</span>
            </div>
          </div>
        </div>
      `;
    });

    // 全盤自化總覽清單
    const selfSummaryItems = [];
    zw.palaces.forEach(p => {
      if (p.selfOut.length || p.selfIn.length) {
        const parts = [
          ...p.selfOut.map(x => `離心↑${x.type}(${x.star})`),
          ...p.selfIn.map(x => `向心↓${x.type}(${x.star}→${x.targetPalace})`)
        ];
        selfSummaryItems.push(`<li><strong>${p.name}（${p.ganzhi}）：</strong>${esc(parts.join("、"))}</li>`);
      }
    });

    // 12 宮快速發射按鈕（依 命→兄→夫… 順排）
    const palaceButtonsHtml = ZiWei.PALACE_NAMES.map((pName, order) => {
      const targetP = zw.palaces.find(p => p.palaceOrder === order);
      if (!targetP) return "";
      const active = activeFly && activeFly.fromBranchIdx === targetP.branchIdx;
      return `<button type="button" class="zw-fly-btn${active ? " active" : ""}" onclick="window.XuChartViews.selectZiWeiFlyPalace(${targetP.branchIdx})">${pName}</button>`;
    }).join("");

    // 十干四化速查表（依目前版本）
    const sihuaTableRows = Cal.STEMS.map((stem, sIdx) => {
      const arr = zw.variantMeta.table[sIdx];
      return `<tr><td><strong>${stem}</strong></td><td>${arr[0]}</td><td>${arr[1]}</td><td>${arr[2]}</td><td>${arr[3]}</td></tr>`;
    }).join("");

    container.innerHTML = `
      <!-- 頂端摘要與流年微調 -->
      <div class="chart-top-bar">
        <div>
          <div class="chart-main-label">
            ${esc(zw.bureauLabel)}・${zw.mingPalace.ganzhi}命宮${zw.laiYinPalace ? `・來因【${zw.laiYinPalace.name}】` : ""}
          </div>
          <div class="chart-sub-label">
            農曆 ${esc(zw.lunar.formatted)}・${zw.hourOpt.shortLabel}・虛歲 ${zw.virtualAge} 歲
          </div>
        </div>
        <div class="year-stepper-pill">
          <button type="button" onclick="window.XuChartViews.shiftBaseYear(-1)" title="前一年">◀</button>
          <span>民${zw.flowRocYear} ${zw.flowYearGZ.ganzhi}</span>
          <button type="button" onclick="window.XuChartViews.shiftBaseYear(1)" title="後一年">▶</button>
        </div>
      </div>

      <!-- 流派四化版本與閏月規則選擇列 -->
      <div class="zw-settings-row">
        <select onchange="window.XuChartViews.setZiWeiVariant(this.value)" title="選擇北派十干四化口訣版本">
          ${variantOptionsHtml}
        </select>
        <select onchange="window.XuChartViews.setZiWeiLeapRule(this.value)" title="選擇農曆閏月排盤規則"${zw.lunar.isLeap ? ' style="border-color:#9e2a22; background:#fff7ed;"' : ""}>
          ${leapOptionsHtml}
        </select>
      </div>

      <!-- 三層四化總覽（生年 / 大限 / 流年） -->
      <div class="zw-sh-stack">
        ${renderSiHuaRowHTML("生年四化", zw.yearStem, zw.yearSiHua)}
        ${zw.currentDaXianPalace && zw.daXianSiHua
          ? renderSiHuaRowHTML(`大限四化（${zw.currentDaXianPalace.name} ${zw.currentDaXianPalace.daXianRange}）`, zw.currentDaXianPalace.stem, zw.daXianSiHua)
          : ""}
        ${renderSiHuaRowHTML(`流年四化（民${zw.flowRocYear} ${zw.flowYearPalace.name}）`, zw.flowYearGZ.stem, zw.flowSiHua)}
      </div>

      <!-- 4×4 經典北派 12 宮方形命盤 -->
      <div class="zw-grid-12">${gridHtml}</div>

      <!-- 圖例說明 -->
      <div class="zw-legend-bar">
        <span><i class="sh-dot sh-lu">祿</i><i class="sh-dot sh-quan">權</i><i class="sh-dot sh-ke">科</i><i class="sh-dot sh-ji">忌</i> 生年四化</span>
        <span><span class="zw-self-tag zw-self-out">↑</span> 離心自化(本宮)</span>
        <span><span class="zw-self-tag zw-self-in">↓</span> 向心自化(入對宮)</span>
        <span><span class="zw-fly-land sh-lu">飛</span> 宮干飛星</span>
      </div>

      <!-- 互動宮干飛星四化解析卡 -->
      <div class="zw-fly-panel">
        <div class="zw-fly-panel-head">
          ⚡ 宮干飛星：<strong>${esc(activeFly.fromPalaceName)}（${activeFly.fromStem}${activeFly.fromBranch}干）</strong>
        </div>
        <div class="zw-fly-btn-bar">${palaceButtonsHtml}</div>
        <div class="zw-fly-list">
          ${activeFly.flights.map(f => `
            <div class="zw-fly-line">
              <span class="sh-badge ${sihuaBadgeClass(f.type)}">${f.type}</span>
              <span class="zw-fly-text">
                <strong>${esc(f.star)}</strong> → 飛入 <strong>${esc(f.targetPalaceName)}（${esc(f.targetBranch)}宮）</strong>
                <span class="zw-fly-rel">${esc(f.relation)}</span>
                ${f.clashPalaceName ? `<span class="zw-clash-tag">沖 ${esc(f.clashPalaceName)}</span>` : ""}
              </span>
            </div>
          `).join("")}
        </div>
      </div>

      <!-- 全盤自化總覽 -->
      <div class="zw-self-summary">
        <div class="zw-fly-panel-head">🌀 全盤離心（↑）／向心（↓）自化一覽</div>
        ${selfSummaryItems.length > 0
          ? `<ul class="zw-self-ul">${selfSummaryItems.join("")}</ul>`
          : `<div style="font-size:11px; color:#726556;">本盤十二宮無離心或向心自化。</div>`
        }
      </div>

      <!-- 可折疊：北派紫微安星與飛星運算公式面板 -->
      <details class="formula-details"${viewState.ziweiFormulaOpen ? " open" : ""} ontoggle="window.XuChartViews.setFormulaOpen('ziwei', this.open)">
        <summary>📐 展開檢視：北派紫微斗數安星與飛星公式</summary>
        <div class="formula-body">
          <div class="formula-item">
            <strong>1. 本盤安星推導步驟（代入實算）</strong>
            <ul>
              <li><strong>農曆換算：</strong>${esc(zw.formulas.lunarRule)}</li>
              <li><strong>命宮／身宮：</strong>${esc(zw.formulas.mingShenRule)}</li>
              <li><strong>宮干／五行局／來因宮：</strong>${esc(zw.formulas.bureauRule)}</li>
              <li><strong>紫微／天府星系：</strong>${esc(zw.formulas.ziweiTianfuRule)}</li>
              <li><strong>四化輔星（左右昌曲）：</strong>${esc(zw.formulas.assistRule)}</li>
              <li><strong>大限與流年：</strong>${esc(zw.formulas.daXianRule)}</li>
            </ul>
          </div>
          <div class="formula-item">
            <strong>2. 北派飛星與自化運算公式</strong>
            <ul>
              <li><strong>宮干飛星：</strong>取發射宮之天干查「十干四化表」得 祿、權、科、忌 四星，追蹤四星所在宮位即為飛化落宮；<strong>化忌落宮必沖其對宮（+6 宮）</strong>。</li>
              <li><strong>離心自化（↑）：</strong>某宮宮干所化之星恰好位於<strong>本宮</strong>內，能量向外散發／反覆變動。</li>
              <li><strong>向心自化（↓）：</strong>某宮宮干所化之星恰好位於<strong>對宮（+6 宮）</strong>內，對宮星曜牽引能量拉回對待軸線。</li>
              <li><strong>來因宮：</strong>十二宮中（寅～亥十宮）宮干與「生年天干」相同者，代表生年四化之源頭宮位。</li>
            </ul>
          </div>
          <div class="formula-item">
            <strong>3. 當前選用十干四化速查表（${esc(zw.variantMeta.name)}）</strong>
            <table class="sihua-ref-table">
              <thead><tr><th>天干</th><th>化祿</th><th>化權</th><th>化科</th><th>化忌</th></tr></thead>
              <tbody>${sihuaTableRows}</tbody>
            </table>
          </div>
        </div>
      </details>
    `;
  }

  // =========================================================================
  // 對外控制介面（供 index.html 呼叫與按鈕事件綁定）
  // =========================================================================
  function switchChartTab(tab) {
    viewState.activeTab = tab;
    const tabs = [
      { id: "name",  btn: "chartTabName",  sec: "nameBoardSection" },
      { id: "bazi",  btn: "chartTabBazi",  sec: "baziBoardSection" },
      { id: "ziwei", btn: "chartTabZiwei", sec: "ziweiBoardSection" }
    ];
    tabs.forEach(t => {
      const btnEl = document.getElementById(t.btn);
      const secEl = document.getElementById(t.sec);
      if (btnEl) btnEl.classList.toggle("active", t.id === tab);
      if (secEl) secEl.classList.toggle("hidden", t.id !== tab);
    });
    refreshAllExtendedCharts();
  }

  function refreshAllExtendedCharts() {
    const ctx = resolveBirthInputContext();
    updateBirthPreviewUI(ctx);
    const baseRocYear = typeof global.getBaseRocYear === "function"
      ? global.getBaseRocYear()
      : Math.max(1, new Date().getFullYear() - 1911);

    renderBaZiBoard(ctx, baseRocYear);
    renderZiWeiBoard(ctx, baseRocYear);
  }

  function selectBaZiDaYun(step) {
    viewState.baziSelectedDaYunStep = step;
    refreshAllExtendedCharts();
  }

  function resetBaZiDaYun() {
    viewState.baziSelectedDaYunStep = null;
    refreshAllExtendedCharts();
  }

  function selectBaZiFlowMonth(order) {
    viewState.baziSelectedFlowMonth = parseInt(order, 10) || 0;
    refreshAllExtendedCharts();
  }

  function setZiWeiVariant(variantId) {
    viewState.ziweiVariantId = variantId;
    refreshAllExtendedCharts();
  }

  function setZiWeiLeapRule(leapRule) {
    viewState.ziweiLeapRule = leapRule;
    refreshAllExtendedCharts();
  }

  function selectZiWeiFlyPalace(branchIdx) {
    viewState.ziweiSelectedFlyBranch = branchIdx;
    refreshAllExtendedCharts();
  }

  function resetInteractiveSelections() {
    viewState.baziSelectedDaYunStep = null;
    viewState.baziSelectedFlowMonth = 0;
    viewState.ziweiSelectedFlyBranch = null;
  }

  function setFormulaOpen(kind, isOpen) {
    if (kind === "bazi") viewState.baziFormulaOpen = Boolean(isOpen);
    if (kind === "ziwei") viewState.ziweiFormulaOpen = Boolean(isOpen);
  }

  function shiftBaseYear(delta) {
    if (typeof global.shiftBaseRocYear === "function") {
      global.shiftBaseRocYear(delta);
    }
  }

  global.XuChartViews = {
    viewState,
    resolveBirthInputContext,
    switchChartTab,
    refreshAllExtendedCharts,
    selectBaZiDaYun,
    resetBaZiDaYun,
    selectBaZiFlowMonth,
    setZiWeiVariant,
    setZiWeiLeapRule,
    selectZiWeiFlyPalace,
    resetInteractiveSelections,
    setFormulaOpen,
    shiftBaseYear
  };
})(window);
