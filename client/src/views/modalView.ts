import type { FusionRecipeDef, TargetPriority } from '@shared/protocol';
import { FUSIONS, REACTIONS, WEAPONS, WEAPON_MAP } from '@shared/data/weapons';
import { STAR_SPD_MULT, calculateTowerDamage } from '@shared/engine/simulation';
import {
  getSvgMarkup,
  iconClose,
  iconCopy,
  iconTicket,
} from '../assets/sprites';
import {
  appState,
  calculateSellRefund,
  computeDailyScore,
  escapeHtml,
  formatCompact,
  getTowerDisplay,
} from '../state/store';
import {
  ELEMENT_LABEL,
  RARITY_COLOR,
  RARITY_TEXT_COLOR,
} from '../theme/palette';

export function renderModal(): string {
  const boot = appState.boot!;
  if (!appState.modal) return '';

  if (appState.modal === 'confirm_exit') {
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:12px;text-align:center;">
          <div style="font-size:17px;font-weight:900;">Thoát trận hiện tại?</div>
          <div style="font-size:12px;font-weight:800;color:#78350F;">Trận đấu hiện tại sẽ kết thúc và bạn sẽ trở về Vườn Nhà.</div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-close-modal" class="btn-3d btn-green hud-stroke" style="font-size:14px;">Tiếp tục đánh</button>
            <button id="btn-confirm-exit-yes" class="btn-3d btn-red" style="font-size:14px;">Thoát ra Sảnh</button>
          </div>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'gems') {
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:16px;font-weight:900;">Cửa Hàng Đổi Ngọc</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>
          <div class="card-amber" style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:13px;font-weight:900;">Ngọc hiện có:</span>
            <span class="pill tabular-nums" style="background:#1E3A8A;color:#FDE68A;font-size:13px;">${boot.gems} Ngọc</span>
          </div>
          <button id="btn-gem-to-ticket" class="btn-3d btn-pink" ${boot.gems < 20 ? 'disabled' : ''}>
            Đổi 20 Ngọc lấy 1 Vé Túi Mù
          </button>
          <button id="btn-gem-to-dust" class="btn-3d btn-chili" ${boot.gems < 10 ? 'disabled' : ''}>
            Đổi 10 Ngọc lấy 150 Bụi Gia Dụng
          </button>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'weapon_detail' && appState.detailWeaponId) {
    const w = WEAPON_MAP[appState.detailWeaponId] ?? WEAPON_MAP.duck;
    const prog = boot.saveData.weapons[w.id] ?? { unlocked: false, level: 1, masteryXp: 0, prestigeCount: 0 };
    const star = appState.weaponStarPreview[w.id] ?? 1;
    const form = w.starForms[star - 1];
    const atk = Math.round(
      calculateTowerDamage({
        baseAtk: w.baseAtk,
        stars: star,
        metaLevel: prog.level,
        masteryLevel: Math.floor(prog.masteryXp / 100),
        gearBonusPct: boot.saveData.gear.filter((g) => g.equippedTo === w.id).reduce((s, g) => s + g.atkBonusPct, 0),
        inMatchBuffMult: 1,
      }),
    );
    const spd = (w.attackSpeed * STAR_SPD_MULT[star]).toFixed(2);
    const rangeTiles = (form.attackRangePx / 60).toFixed(1);
    const gear = boot.saveData.gear[0];
    const isGearEquippedHere = gear?.equippedTo === w.id;

    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:8px;">
              <div style="width:54px;height:54px;border-radius:14px;border:2px solid #3B2010;background:#FDE68A;padding:4px;">
                ${getSvgMarkup(form.svgPath, form.name)}
              </div>
              <div>
                <div style="font-size:14px;font-weight:900;">${escapeHtml(form.name)}</div>
                <div style="font-size:11px;font-weight:800;color:#78350F;">Lv.${prog.level} · Thông thạo ${prog.masteryXp} · ${ELEMENT_LABEL[w.element]}</div>
              </div>
            </div>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
            ${([1, 2, 3] as const)
              .map(
                (s) =>
                  `<button data-detail-star="${s}" class="btn-3d ${star === s ? 'btn-gold' : 'btn-cream'} btn-compact">Xem ${s}★</button>`,
              )
              .join('')}
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;text-align:center;">
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">Công</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${atk}</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">Tốc</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${spd}/s</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">Tầm</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${rangeTiles} ô</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">Chí mạng</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${Math.round(w.critChance * 100)}%</div></div>
          </div>

          <div class="card-cream" style="font-size:11px;font-weight:800;display:flex;flex-direction:column;gap:4px;">
            <div><strong>Khống chế và kiểu đánh:</strong> ${escapeHtml(w.ccSummary)}</div>
            <div><strong>Lv.5:</strong> ${escapeHtml(w.passives.lv5)}</div>
            <div><strong>Lv.10:</strong> ${escapeHtml(w.passives.lv10)}</div>
            <div><strong>Lv.15:</strong> ${escapeHtml(w.passives.lv15)}</div>
          </div>

          ${
            gear && prog.unlocked
              ? `<button id="btn-attach-gear-here" class="btn-3d ${isGearEquippedHere ? 'btn-cream' : 'btn-chili'}" ${isGearEquippedHere ? 'disabled' : ''}>
                  ${isGearEquippedHere ? `Đang gắn ${escapeHtml(gear.name)} (+${gear.level})` : `Gắn ${escapeHtml(gear.name)} (+${gear.level}) vào trụ này`}
                </button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  if (appState.modal === 'account') {
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:16px;font-weight:900;">Tài Khoản 2 Lớp</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div class="card-amber" style="text-align:center;">
            <div style="font-size:11px;font-weight:800;color:#78350F;">Lớp 1: Mã Khôi Phục Đổi Máy</div>
            <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:4px;">
              <span style="font-size:18px;font-weight:900;letter-spacing:1px;">${escapeHtml(boot.recoveryCode)}</span>
              <button id="btn-copy-recovery" class="btn-3d btn-white btn-compact">
                <span style="width:14px;height:14px;display:inline-block;">${iconCopy()}</span>
                <span>Chép</span>
              </button>
            </div>
            <div style="font-size:11px;font-weight:800;color:#78350F;margin-top:4px;">
              PIN: ${boot.hasPin ? 'Đã cài (4 số)' : 'Chưa cài'} · Bản lưu v.${boot.saveVersion}
            </div>
          </div>

          <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:900;">Đặt hoặc Cập Nhật PIN 4 Số</div>
            <div style="display:flex;gap:6px;">
              <input id="input-set-pin" maxlength="4" inputmode="numeric" placeholder="VD: 1912" />
              <button id="btn-set-pin" class="btn-3d btn-gold" style="white-space:nowrap;">Lưu PIN</button>
            </div>
          </div>

          <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:900;">Khôi Phục Từ Máy Khác (Mã và PIN)</div>
            <input id="input-rec-code" class="is-upper" placeholder="Mã VIT-XXXX-XX" />
            <div style="display:flex;gap:6px;">
              <input id="input-rec-pin" maxlength="4" inputmode="numeric" placeholder="PIN 4 số" />
              <button id="btn-recover-acct" class="btn-3d btn-blue" style="white-space:nowrap;">Khôi Phục</button>
            </div>
          </div>

          <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;">
            <div>
              <div style="font-size:12px;font-weight:900;">Lớp 2: Liên Kết Google</div>
              <div style="font-size:11px;font-weight:700;color:#78350F;">${boot.googleLinked ? 'Đã gắn Google' : 'Chưa gắn tài khoản Google'}</div>
            </div>
            <button id="btn-link-google" class="btn-3d btn-blue btn-compact" ${boot.googleLinked ? 'disabled' : ''}>
              ${boot.googleLinked ? 'Đã Gắn' : 'Gắn 1 Chạm'}
            </button>
          </div>

          <button id="btn-modal-sync" class="btn-3d btn-green hud-stroke" style="width:100%;font-size:16px;">ĐỒNG BỘ ĐÁM MÂY NGAY</button>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'gacha') {
    const isFtueReward = Boolean(appState.match?.mode === 'FTUE' && appState.match?.isVictory);
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;text-align:center;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:16px;font-weight:900;">${isFtueReward ? 'Quà Tân Thủ: Xé Túi Mù!' : 'Xé Túi Mù'}</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div class="pill" style="align-self:center;background:#BE123C;color:#FFFFFF;">
            <span style="width:14px;height:14px;display:inline-block;">${iconTicket()}</span>
            <span>Vé hiện có: ${boot.tickets} · Xé x5 chắc chắn mở khóa mới!</span>
          </div>

          <div style="display:flex;justify-content:center;padding:6px;">
            <div class="${appState.gachaAnimating ? 'anim-rip' : ''}" style="width:118px;height:118px;border-radius:24px;border:3px solid #3B2010;background:linear-gradient(135deg,#FDE68A 0%,#F59E0B 50%,#BE123C 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;box-shadow:0 6px 0 #3B2010;">
              <div style="width:60px;height:60px;background:#FFF8EC;border-radius:14px;border:2px solid #3B2010;padding:4px;">
                ${getSvgMarkup('/assets/weapons/weapon_duck_s2.svg', 'Túi Mù')}
              </div>
              <span style="font-size:12px;font-weight:900;color:#FFFFFF;margin-top:4px;" class="hud-stroke">TÚI MÙ 5/5</span>
            </div>
          </div>

          <div class="card-cream" style="min-height:74px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;">
            ${
              appState.gachaResults.length === 0
                ? `<span style="font-size:12px;font-weight:800;color:#78350F;">Bấm Xé x1 hoặc Xé x5 để nhận Trang phục và mở khóa 24 Vũ Khí!</span>`
                : appState.gachaResults
                    .map(
                      (item) => `
                  <span class="pill" style="background:${RARITY_COLOR[item.rarity] ?? '#CBD5E1'};color:${RARITY_TEXT_COLOR[item.rarity] ?? '#3B2010'};">
                    ${escapeHtml(item.label)}${item.isDuplicate ? ` (+${item.dustGain} Bụi)` : ' (MỚI!)'}
                  </span>
                `,
                    )
                    .join('')
            }
          </div>

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-pull-1" class="btn-3d btn-pink" ${boot.tickets < 1 ? 'disabled' : ''}>XÉ x1 (1 Vé)</button>
            <button id="btn-pull-5" class="btn-3d btn-orange" ${boot.tickets < 5 ? 'disabled' : ''}>XÉ x5 (5 Vé)</button>
          </div>
          ${
            isFtueReward
              ? `<button id="btn-ftue-done" class="btn-3d btn-green hud-stroke" style="font-size:16px;">VỀ SẢNH CHÍNH</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  if (appState.modal === 'encyclopedia') {
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;height:82dvh;">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <span style="font-size:16px;font-weight:900;">Bách Khoa Toàn Thư (24+10)</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;flex-shrink:0;">
            <button data-ency-tab="WEAPONS" class="btn-3d ${appState.encyclopediaTab === 'WEAPONS' ? 'btn-gold' : 'btn-cream'} btn-compact">24 Vũ Khí</button>
            <button data-ency-tab="FUSIONS" class="btn-3d ${appState.encyclopediaTab === 'FUSIONS' ? 'btn-chili' : 'btn-cream'} btn-compact">10 Trụ 4★</button>
            <button data-ency-tab="REACTIONS" class="btn-3d ${appState.encyclopediaTab === 'REACTIONS' ? 'btn-blue' : 'btn-cream'} btn-compact">5 Phản Ứng</button>
          </div>

          <div class="modal-scroll-list no-scrollbar">
            ${
              appState.encyclopediaTab === 'WEAPONS'
                ? WEAPONS.map(
                    (w) => `
                  <div class="card-cream" style="display:flex;gap:8px;align-items:flex-start;">
                    <div style="width:48px;height:48px;background:#FFFFFF;border:2px solid #3B2010;border-radius:12px;padding:3px;flex-shrink:0;">
                      ${getSvgMarkup(w.starForms[2].svgPath, w.name)}
                    </div>
                    <div style="min-width:0;flex:1;">
                      <div style="font-size:13px;font-weight:900;">${w.code}. ${escapeHtml(w.name)} (${ELEMENT_LABEL[w.element]})</div>
                      <div style="font-size:11px;font-weight:800;color:#78350F;">${escapeHtml(w.ccSummary)}</div>
                      <div style="font-size:10px;font-weight:700;color:#3B2010;margin-top:2px;">Lv5: ${escapeHtml(w.passives.lv5)}</div>
                    </div>
                  </div>
                `,
                  ).join('')
                : appState.encyclopediaTab === 'FUSIONS'
                  ? FUSIONS.map((f: FusionRecipeDef) => {
                      const a = WEAPON_MAP[f.ingredientA];
                      const b = WEAPON_MAP[f.ingredientB];
                      return `
                        <div class="card" style="background:linear-gradient(135deg,#FFF8EC 0%,#FDE68A 100%);display:flex;flex-direction:column;gap:6px;">
                          <div style="display:flex;align-items:center;justify-content:space-between;">
                            <span style="font-size:13px;font-weight:900;">${f.code}. ${escapeHtml(f.name)} (4★)</span>
                            <span class="pill" style="background:#BE123C;color:#FFFFFF;">${ELEMENT_LABEL[f.element]}</span>
                          </div>
                          <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
                            <div style="width:38px;height:38px;background:#FFFFFF;border:2px solid #3B2010;border-radius:10px;padding:2px;">${getSvgMarkup(a.starForms[2].svgPath, a.name)}</div>
                            <span style="font-weight:900;">+</span>
                            <div style="width:38px;height:38px;background:#FFFFFF;border:2px solid #3B2010;border-radius:10px;padding:2px;">${getSvgMarkup(b.starForms[2].svgPath, b.name)}</div>
                            <span style="font-weight:900;">=</span>
                            <div style="width:46px;height:46px;background:#FFF8EC;border:3px solid #BE123C;border-radius:12px;padding:2px;">${getSvgMarkup(f.svgPath, f.name)}</div>
                          </div>
                          <div style="font-size:11px;font-weight:800;color:#3B2010;">${escapeHtml(a.starForms[2].name)} 3★ + ${escapeHtml(b.starForms[2].name)} 3★ · ${escapeHtml(f.ultimateDesc)}</div>
                        </div>
                      `;
                    }).join('')
                  : REACTIONS.map(
                      (r) => `
                  <div class="card-cream">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                      <span style="font-size:13px;font-weight:900;">${escapeHtml(r.name)}</span>
                      <span class="pill" style="background:#EA580C;color:#FFFFFF;">${ELEMENT_LABEL[r.trigger[0]]} + ${ELEMENT_LABEL[r.trigger[1]]}</span>
                    </div>
                    <div style="font-size:11px;font-weight:800;color:#78350F;margin-top:4px;">${escapeHtml(r.effectSummary)}</div>
                  </div>
                `,
                    ).join('')
            }
          </div>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'inspect' && appState.match && appState.selectedBoardIdx !== null) {
    const cell = appState.match.board[appState.selectedBoardIdx];
    if (!cell || cell.kind !== 'TOWER') return '';
    const disp = getTowerDisplay(cell.towerId, cell.stars);
    const gearBonus = boot.saveData.gear
      .filter((g) => g.equippedTo === cell.towerId)
      .reduce((s, g) => s + g.atkBonusPct, 0);
    const dmg = Math.round(
      calculateTowerDamage({
        baseAtk: disp.baseAtk,
        stars: cell.stars,
        metaLevel: cell.level,
        masteryLevel: Math.floor((boot.saveData.weapons[cell.towerId]?.masteryXp ?? 0) / 100),
        gearBonusPct: gearBonus,
        inMatchBuffMult: cell.gifted ? 1.2 : 1,
      }),
    );
    const spd = (disp.attackSpeed * STAR_SPD_MULT[cell.stars]).toFixed(2);
    const rangeTiles = (disp.rangePx / 60).toFixed(1);
    const relatedRecipes = FUSIONS.filter(
      (f) => f.ingredientA === cell.towerId || f.ingredientB === cell.towerId,
    );
    const refund = calculateSellRefund(appState.match.summonCost, cell.stars);

    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;">
          <div style="display:flex;align-items:center;justify-content:space-between;">
            <div style="display:flex;align-items:center;gap:8px;">
              <div style="width:46px;height:46px;border-radius:12px;border:2px solid #3B2010;background:#FDE68A;padding:3px;">
                ${getSvgMarkup(disp.svgPath, disp.name)}
              </div>
              <div>
                <div style="font-size:14px;font-weight:900;">${escapeHtml(disp.name)} (${cell.stars}★)</div>
                <div style="font-size:11px;font-weight:800;color:#78350F;">Lv.${cell.level} · Nguyên tố ${ELEMENT_LABEL[disp.element]}</div>
              </div>
            </div>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="Đóng">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;text-align:center;">
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">Công</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${dmg}</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">Tốc</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${spd}/s</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">Tầm</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${rangeTiles} ô</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">Chí mạng</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${Math.round(disp.critChance * 100)}%</div></div>
          </div>

          <div class="card-cream" style="font-size:11px;font-weight:800;">
            Hiệu ứng: ${escapeHtml(disp.ccSummary)}
          </div>

          ${
            relatedRecipes.length > 0
              ? `
            <div class="pill" style="background:#BE123C;color:#FFFFFF;white-space:normal;">
              Công thức 4★: ${relatedRecipes
                .map((r) => `${r.name} (+ ${WEAPON_MAP[r.ingredientA === cell.towerId ? r.ingredientB : r.ingredientA].name} 3★)`)
                .join(' · ')}
            </div>
          `
              : ''
          }

          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:12px;font-weight:900;">Ưu tiên mục tiêu:</span>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;flex:1;">
              ${(
                [
                  { id: 'FIRST', label: 'Gần Nồi' },
                  { id: 'STRONGEST', label: 'Máu Cao' },
                  { id: 'LOWEST_HP', label: 'Ít Máu' },
                ] as Array<{ id: TargetPriority; label: string }>
              )
                .map(
                  (p) =>
                    `<button data-prio="${p.id}" class="btn-3d ${cell.targetPriority === p.id ? 'btn-blue' : 'btn-cream'} btn-compact" style="font-size:11px;">${p.label}</button>`,
                )
                .join('')}
            </div>
          </div>

          <button id="btn-modal-sell" class="btn-3d btn-red" style="width:100%;">Bán Trụ Này (+${refund}g)</button>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'result' && appState.match && appState.resultRewards) {
    const m = appState.match;
    const r = appState.resultRewards;
    const dailyScore = r.dailyScore ?? computeDailyScore(m);

    return `
      <div class="modal-overlay">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;text-align:center;">
          <span class="pill" style="align-self:center;background:${m.isVictory ? '#15803D' : '#BE123C'};color:#FFFFFF;">
            ${m.isVictory ? 'CHIẾN THẮNG' : 'THẤT BẠI'}
          </span>
          <div style="font-size:19px;font-weight:900;">${escapeHtml(r.title)}</div>

          ${
            m.mode === 'DAILY'
              ? `
            <div class="card-cream" style="display:flex;flex-direction:column;gap:4px;">
              <div style="font-size:12px;font-weight:900;color:#78350F;">${escapeHtml(appState.dailyChallenge.title)}</div>
              <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;">
                <span class="pill" style="background:#0D9488;color:#FFFFFF;">Mã #${appState.dailyChallenge.seed % 10000}</span>
                <span class="pill tabular-nums" style="background:#1E3A8A;color:#FFFFFF;">Điểm Thực Đơn: ${formatCompact(dailyScore)}</span>
              </div>
            </div>
          `
              : ''
          }

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">Đợt</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.wave}/${m.maxWaves}</div></div>
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">Quái Hạ</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.enemiesDefeated}</div></div>
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">Phản Ứng</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.reactionsTriggered}</div></div>
          </div>

          <div class="card-amber" style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <span class="pill">+${r.coins} Xu</span>
            ${r.gems > 0 ? `<span class="pill" style="background:#1D4ED8;color:#FFFFFF;">+${r.gems} Ngọc</span>` : ''}
            ${r.dust > 0 ? `<span class="pill">+${r.dust} Bụi</span>` : ''}
            ${r.tickets > 0 ? `<span class="pill" style="background:#F472B6;">+${r.tickets} Vé Túi Mù</span>` : ''}
            ${r.ratePct ? `<span class="pill">Tỉ lệ thưởng: ${r.ratePct}%</span>` : ''}
          </div>

          ${
            r.newGear
              ? `<div class="card-cream" style="font-size:12px;font-weight:900;">Nhận Phụ Kiện Mới: <span style="color:#BE123C;">${escapeHtml(r.newGear.name)} (${r.newGear.rarity})</span></div>`
              : ''
          }

          ${
            appState.towerLoopCountdownSec !== null
              ? `<div style="font-size:12px;font-weight:900;color:#78350F;">Tự động leo tầng tiếp sau ${appState.towerLoopCountdownSec}s...</div>`
              : ''
          }

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-result-lobby" class="btn-3d btn-cream">Về Vườn Nhà</button>
            <button id="btn-result-replay" class="btn-3d btn-green hud-stroke" style="font-size:16px;">Đánh Tiếp</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}
