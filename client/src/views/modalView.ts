import type { FusionRecipeDef, TargetPriority } from '@shared/protocol';
import { VOTE_CARD_MAP } from '@shared/data/chapters';
import { FUSIONS, REACTIONS, WEAPONS, WEAPON_MAP } from '@shared/data/weapons';
import { STAR_SPD_MULT, calculateTowerDamage, getVoteModifiers } from '@shared/engine/simulation';
import {
  getElementLabel,
  getFusionText,
  getRarityLabel,
  getReactionText,
  getVoteCardText,
  getWeaponText,
  t,
} from '@shared/i18n';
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
  RARITY_COLOR,
  RARITY_TEXT_COLOR,
} from '../theme/palette';

export function renderModal(): string {
  const boot = appState.boot!;
  if (!appState.modal) return '';

  if (appState.modal === 'battle_buffs' && appState.match) {
    const m = appState.match;
    const mods = getVoteModifiers(m.activeVoteCards);
    const atkPct = Math.round((mods.atkMult - 1) * 100);
    const spdPct = Math.round((mods.speedMult - 1) * 100);
    const reactPct = Math.round((mods.reactionDmgMult - 1) * 100);
    const dblPct = Math.round(mods.doubleStarChance * 100);

    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:10px;max-height:82dvh;overflow-y:auto;">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span style="font-size:16px;font-weight:900;">${escapeHtml(t('combat:buffsModalTitle'))} (${m.activeVoteCards.length})</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div class="card-amber" style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:900;color:#78350F;">${escapeHtml(t('combat:buffsSummaryTitle'))}</div>
            <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;font-size:12px;font-weight:800;">
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatAtk'))}: <strong>${atkPct >= 0 ? `+${atkPct}%` : `${atkPct}%`}</strong></div>
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatSpd'))}: <strong>${spdPct >= 0 ? `+${spdPct}%` : `${spdPct}%`}</strong></div>
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatDiscount'))}: <strong>-${mods.summonDiscountGold}g</strong></div>
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatReaction'))}: <strong>+${reactPct}%</strong></div>
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatChain'))}: <strong>+${mods.extraChainTargets}</strong></div>
              <div class="card-cream" style="padding:6px 8px;">${escapeHtml(t('combat:buffStatDoubleStar'))}: <strong>${dblPct}%</strong></div>
            </div>
          </div>

          ${
            m.activeVoteCards.length === 0
              ? `<div class="card-cream" style="font-size:12px;font-weight:800;color:#78350F;text-align:center;">${escapeHtml(t('combat:buffsEmpty'))}</div>`
              : `<div style="display:flex;flex-direction:column;gap:6px;">
                  ${m.activeVoteCards
                    .map((cardId) => {
                      const def = VOTE_CARD_MAP[cardId];
                      const txt = getVoteCardText(cardId);
                      return `
                        <div class="card-cream" style="display:flex;flex-direction:column;gap:3px;padding:8px 10px;">
                          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
                            <span style="font-size:13px;font-weight:900;">${escapeHtml(txt.title)}</span>
                            <span class="pill" style="background:#FDE68A;font-size:10px;">${escapeHtml(def?.category ?? 'BUFF')}</span>
                          </div>
                          <div style="font-size:11px;font-weight:700;color:#78350F;">${escapeHtml(txt.desc)}</div>
                        </div>
                      `;
                    })
                    .join('')}
                </div>`
          }
        </div>
      </div>
    `;
  }

  if (appState.modal === 'confirm_exit') {
    return `
      <div class="modal-overlay" id="modal-backdrop">
        <div class="modal-card" role="dialog" aria-modal="true" style="gap:12px;text-align:center;">
          <div style="font-size:17px;font-weight:900;">${escapeHtml(t('ui:modals.confirmExitTitle'))}</div>
          <div style="font-size:12px;font-weight:800;color:#78350F;">${escapeHtml(t('ui:modals.confirmExitDesc'))}</div>
          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-close-modal" class="btn-3d btn-green hud-stroke" style="font-size:14px;">${escapeHtml(t('ui:modals.confirmExitNo'))}</button>
            <button id="btn-confirm-exit-yes" class="btn-3d btn-red" style="font-size:14px;">${escapeHtml(t('ui:modals.confirmExitYes'))}</button>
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
            <span style="font-size:16px;font-weight:900;">${escapeHtml(t('ui:modals.gemsTitle'))}</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>
          <div class="card-amber" style="display:flex;align-items:center;justify-content:space-between;">
            <span style="font-size:13px;font-weight:900;">${escapeHtml(t('ui:common.gems', { count: boot.gems }))}</span>
            <span class="pill tabular-nums" style="background:#1E3A8A;color:#FDE68A;font-size:13px;">${boot.gems}</span>
          </div>
          <button id="btn-gem-to-ticket" class="btn-3d btn-pink" ${boot.gems < 20 ? 'disabled' : ''}>
            ${escapeHtml(t('ui:modals.buyTicket'))}
          </button>
          <button id="btn-gem-to-dust" class="btn-3d btn-chili" ${boot.gems < 10 ? 'disabled' : ''}>
            10 ${escapeHtml(t('ui:common.gems', { count: '' }).trim())} · +150 ${escapeHtml(t('ui:common.dust', { count: '' }).trim())}
          </button>
        </div>
      </div>
    `;
  }

  if (appState.modal === 'weapon_detail' && appState.detailWeaponId) {
    const w = WEAPON_MAP[appState.detailWeaponId] ?? WEAPON_MAP.duck;
    const wTxt = getWeaponText(w.id);
    const prog = boot.saveData.weapons[w.id] ?? { unlocked: false, level: 1, masteryXp: 0, prestigeCount: 0 };
    const star = appState.weaponStarPreview[w.id] ?? 1;
    const form = w.starForms[star - 1];
    const formTxt = wTxt.starForms[star - 1] ?? form;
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
                ${getSvgMarkup(form.svgPath, formTxt.name)}
              </div>
              <div>
                <div style="font-size:14px;font-weight:900;">${escapeHtml(formTxt.name)}</div>
                <div style="font-size:11px;font-weight:800;color:#78350F;">Lv.${prog.level} · XP ${prog.masteryXp} · ${escapeHtml(getElementLabel(w.element))}</div>
              </div>
            </div>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
            ${([1, 2, 3] as const)
              .map(
                (s) =>
                  `<button data-detail-star="${s}" class="btn-3d ${star === s ? 'btn-gold' : 'btn-cream'} btn-compact">${s}★</button>`,
              )
              .join('')}
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;text-align:center;">
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">ATK</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${atk}</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">SPD</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${spd}/s</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">RNG</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${rangeTiles}</div></div>
            <div class="card-cream" style="padding:6px;"><div style="font-size:10px;">CRIT</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${Math.round(w.critChance * 100)}%</div></div>
          </div>

          <div class="card-cream" style="font-size:11px;font-weight:800;display:flex;flex-direction:column;gap:4px;">
            <div><strong>${escapeHtml(t('ui:modals.weaponStatsTitle', { star }))}:</strong> ${escapeHtml(wTxt.ccSummary)}</div>
            <div><strong>Lv.5:</strong> ${escapeHtml(wTxt.passives.lv5)}</div>
            <div><strong>Lv.10:</strong> ${escapeHtml(wTxt.passives.lv10)}</div>
            <div><strong>Lv.15:</strong> ${escapeHtml(wTxt.passives.lv15)}</div>
          </div>

          ${
            gear && prog.unlocked
              ? `<button id="btn-attach-gear-here" class="btn-3d ${isGearEquippedHere ? 'btn-cream' : 'btn-chili'}" ${isGearEquippedHere ? 'disabled' : ''}>
                  ${escapeHtml(gear.name)} (+${gear.level}) · ${isGearEquippedHere ? escapeHtml(t('ui:arsenal.inDeck')) : escapeHtml(t('ui:arsenal.gearCycleEquip'))}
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
            <span style="font-size:16px;font-weight:900;">${escapeHtml(t('ui:modals.accountTitle'))}</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div class="card-amber" style="text-align:center;">
            <div style="font-size:11px;font-weight:800;color:#78350F;">${escapeHtml(t('ui:modals.recoveryCodeLabel', { code: boot.recoveryCode }))}</div>
            <div style="display:flex;align-items:center;justify-content:center;gap:8px;margin-top:4px;">
              <span style="font-size:18px;font-weight:900;letter-spacing:1px;">${escapeHtml(boot.recoveryCode)}</span>
              <button id="btn-copy-recovery" class="btn-3d btn-white btn-compact">
                <span style="width:14px;height:14px;display:inline-block;">${iconCopy()}</span>
                <span>Copy</span>
              </button>
            </div>
            <div style="font-size:11px;font-weight:800;color:#78350F;margin-top:4px;">
              PIN: ${boot.hasPin ? '4 digits' : '--'} · v.${boot.saveVersion}
            </div>
          </div>

          <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:900;">${escapeHtml(t('ui:modals.pinTitle'))}</div>
            <div style="display:flex;gap:6px;">
              <input id="input-set-pin" maxlength="4" inputmode="numeric" placeholder="${escapeHtml(t('ui:modals.pinPlaceholder'))}" />
              <button id="btn-set-pin" class="btn-3d btn-gold" style="white-space:nowrap;">${escapeHtml(t('ui:modals.savePinBtn'))}</button>
            </div>
          </div>

          <div class="card-cream" style="display:flex;flex-direction:column;gap:6px;">
            <div style="font-size:12px;font-weight:900;">${escapeHtml(t('ui:modals.recoverTitle'))}</div>
            <input id="input-rec-code" class="is-upper" placeholder="${escapeHtml(t('ui:modals.recoverCodePlaceholder'))}" />
            <div style="display:flex;gap:6px;">
              <input id="input-rec-pin" maxlength="4" inputmode="numeric" placeholder="PIN" />
              <button id="btn-recover-acct" class="btn-3d btn-blue" style="white-space:nowrap;">${escapeHtml(t('ui:modals.recoverBtn'))}</button>
            </div>
          </div>

          <div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px;">
            <span style="font-size:12px;font-weight:900;">Google Sync</span>
            <button id="btn-link-google" class="btn-3d btn-blue btn-compact" ${boot.googleLinked ? 'disabled' : ''}>
              ${boot.googleLinked ? 'OK' : 'Link Google'}
            </button>
          </div>

          <div style="display:grid;grid-template-columns:1fr auto;gap:8px;">
            <button id="btn-modal-sync" class="btn-3d btn-green hud-stroke" style="font-size:15px;">${escapeHtml(t('ui:home.syncBtn'))}</button>
            <button id="btn-modal-toggle-lang" class="btn-3d btn-gold btn-compact">${appState.language.toUpperCase()}</button>
          </div>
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
            <span style="font-size:16px;font-weight:900;">${escapeHtml(t('ui:modals.gachaTitle'))}</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div class="pill" style="align-self:center;background:#BE123C;color:#FFFFFF;">
            <span style="width:14px;height:14px;display:inline-block;">${iconTicket()}</span>
            <span>${escapeHtml(t('ui:common.tickets', { count: boot.tickets }))} · 5/5 Pity</span>
          </div>

          <div style="display:flex;justify-content:center;padding:6px;">
            <div class="${appState.gachaAnimating ? 'anim-rip' : ''}" style="width:118px;height:118px;border-radius:24px;border:3px solid #3B2010;background:linear-gradient(135deg,#FDE68A 0%,#F59E0B 50%,#BE123C 100%);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:8px;box-shadow:0 6px 0 #3B2010;">
              <div style="width:60px;height:60px;background:#FFF8EC;border-radius:14px;border:2px solid #3B2010;padding:4px;">
                ${getSvgMarkup('/assets/weapons/weapon_duck_s2.svg', 'Blind Box')}
              </div>
              <span style="font-size:12px;font-weight:900;color:#FFFFFF;margin-top:4px;" class="hud-stroke">5/5</span>
            </div>
          </div>

          <div class="card-cream" style="min-height:74px;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;">
            ${
              appState.gachaResults.length === 0
                ? `<span style="font-size:12px;font-weight:800;color:#78350F;">${escapeHtml(t('ui:modals.gachaNew'))}</span>`
                : appState.gachaResults
                    .map(
                      (item) => `
                  <span class="pill" style="background:${RARITY_COLOR[item.rarity] ?? '#CBD5E1'};color:${RARITY_TEXT_COLOR[item.rarity] ?? '#3B2010'};">
                    ${escapeHtml(item.label)} (${item.isDuplicate ? escapeHtml(t('ui:modals.gachaDup', { dust: item.dustGain })) : 'NEW'})
                  </span>
                `,
                    )
                    .join('')
            }
          </div>

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-pull-1" class="btn-3d btn-pink" ${boot.tickets < 1 ? 'disabled' : ''}>${escapeHtml(t('ui:modals.pull1'))}</button>
            <button id="btn-pull-5" class="btn-3d btn-orange" ${boot.tickets < 5 ? 'disabled' : ''}>5x</button>
          </div>
          ${
            isFtueReward
              ? `<button id="btn-ftue-done" class="btn-3d btn-green hud-stroke" style="font-size:16px;">${escapeHtml(t('ui:modals.resultLobby'))}</button>`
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
            <span style="font-size:16px;font-weight:900;">${escapeHtml(t('ui:modals.encyTitle'))}</span>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;flex-shrink:0;">
            <button data-ency-tab="WEAPONS" class="btn-3d ${appState.encyclopediaTab === 'WEAPONS' ? 'btn-gold' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:modals.encyWeapons'))}</button>
            <button data-ency-tab="FUSIONS" class="btn-3d ${appState.encyclopediaTab === 'FUSIONS' ? 'btn-chili' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:modals.encyFusions'))}</button>
            <button data-ency-tab="REACTIONS" class="btn-3d ${appState.encyclopediaTab === 'REACTIONS' ? 'btn-blue' : 'btn-cream'} btn-compact">${escapeHtml(t('ui:modals.encyReactions'))}</button>
          </div>

          <div class="modal-scroll-list no-scrollbar">
            ${
              appState.encyclopediaTab === 'WEAPONS'
                ? WEAPONS.map((w) => {
                    const wTxt = getWeaponText(w.id);
                    return `
                  <div class="card-cream" style="display:flex;gap:8px;align-items:flex-start;">
                    <div style="width:48px;height:48px;background:#FFFFFF;border:2px solid #3B2010;border-radius:12px;padding:3px;flex-shrink:0;">
                      ${getSvgMarkup(w.starForms[2].svgPath, wTxt.name)}
                    </div>
                    <div style="min-width:0;flex:1;">
                      <div style="font-size:13px;font-weight:900;">${w.code}. ${escapeHtml(wTxt.name)} (${escapeHtml(getElementLabel(w.element))})</div>
                      <div style="font-size:11px;font-weight:800;color:#78350F;">${escapeHtml(wTxt.ccSummary)}</div>
                      <div style="font-size:10px;font-weight:700;color:#3B2010;margin-top:2px;">Lv5: ${escapeHtml(wTxt.passives.lv5)}</div>
                    </div>
                  </div>
                `;
                  }).join('')
                : appState.encyclopediaTab === 'FUSIONS'
                  ? FUSIONS.map((f: FusionRecipeDef) => {
                      const a = WEAPON_MAP[f.ingredientA];
                      const b = WEAPON_MAP[f.ingredientB];
                      const aTxt = getWeaponText(a.id);
                      const bTxt = getWeaponText(b.id);
                      const fTxt = getFusionText(f.id);
                      return `
                        <div class="card" style="background:linear-gradient(135deg,#FFF8EC 0%,#FDE68A 100%);display:flex;flex-direction:column;gap:6px;">
                          <div style="display:flex;align-items:center;justify-content:space-between;">
                            <span style="font-size:13px;font-weight:900;">${f.code}. ${escapeHtml(fTxt.name)} (4★)</span>
                            <span class="pill" style="background:#BE123C;color:#FFFFFF;">${escapeHtml(getElementLabel(f.element))}</span>
                          </div>
                          <div style="display:flex;align-items:center;justify-content:center;gap:6px;">
                            <div style="width:38px;height:38px;background:#FFFFFF;border:2px solid #3B2010;border-radius:10px;padding:2px;">${getSvgMarkup(a.starForms[2].svgPath, aTxt.name)}</div>
                            <span style="font-weight:900;">+</span>
                            <div style="width:38px;height:38px;background:#FFFFFF;border:2px solid #3B2010;border-radius:10px;padding:2px;">${getSvgMarkup(b.starForms[2].svgPath, bTxt.name)}</div>
                            <span style="font-weight:900;">=</span>
                            <div style="width:46px;height:46px;background:#FFF8EC;border:3px solid #BE123C;border-radius:12px;padding:2px;">${getSvgMarkup(f.svgPath, fTxt.name)}</div>
                          </div>
                          <div style="font-size:11px;font-weight:800;color:#3B2010;">${escapeHtml(aTxt.starForms[2].name)} 3★ + ${escapeHtml(bTxt.starForms[2].name)} 3★ · ${escapeHtml(fTxt.ultimateDesc)}</div>
                        </div>
                      `;
                    }).join('')
                  : REACTIONS.map((r) => {
                      const rTxt = getReactionText(r.id);
                      return `
                  <div class="card-cream">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                      <span style="font-size:13px;font-weight:900;">${escapeHtml(rTxt.name)}</span>
                      <span class="pill" style="background:#EA580C;color:#FFFFFF;">${escapeHtml(getElementLabel(r.trigger[0]))} + ${escapeHtml(getElementLabel(r.trigger[1]))}</span>
                    </div>
                    <div style="font-size:11px;font-weight:800;color:#78350F;margin-top:4px;">${escapeHtml(rTxt.effectSummary)}</div>
                  </div>
                `;
                    }).join('')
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
                <div style="font-size:11px;font-weight:800;color:#78350F;">Lv.${cell.level} · ${escapeHtml(getElementLabel(disp.element))}</div>
              </div>
            </div>
            <button id="btn-close-modal" class="btn-3d btn-red" style="width:44px;padding:0;" aria-label="${escapeHtml(t('ui:common.close'))}">
              <span style="width:18px;height:18px;display:block;">${iconClose()}</span>
            </button>
          </div>

          <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;text-align:center;">
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">ATK</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${dmg}</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">SPD</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${spd}/s</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">RNG</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${rangeTiles}</div></div>
            <div class="card-cream" style="padding:5px;"><div style="font-size:10px;">CRIT</div><div class="tabular-nums" style="font-size:13px;font-weight:900;">${Math.round(disp.critChance * 100)}%</div></div>
          </div>

          <div class="card-cream" style="font-size:11px;font-weight:800;">
            ${escapeHtml(disp.ccSummary)}
          </div>

          ${
            relatedRecipes.length > 0
              ? `
            <div class="pill" style="background:#BE123C;color:#FFFFFF;white-space:normal;">
              ${escapeHtml(t('ui:modals.inspectFusionHint'))} ${relatedRecipes
                .map((r) => `${getFusionText(r.id).name} (+ ${getWeaponText(r.ingredientA === cell.towerId ? r.ingredientB : r.ingredientA).name} 3★)`)
                .join(' · ')}
            </div>
          `
              : ''
          }

          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">
            <span style="font-size:12px;font-weight:900;">${escapeHtml(t('ui:modals.inspectPriority'))}</span>
            <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;flex:1;">
              ${(
                [
                  { id: 'FIRST', label: t('combat:prioFirst') },
                  { id: 'STRONGEST', label: t('combat:prioStrongest') },
                  { id: 'LOWEST_HP', label: t('combat:prioLowest') },
                ] as Array<{ id: TargetPriority; label: string }>
              )
                .map(
                  (p) =>
                    `<button data-prio="${p.id}" class="btn-3d ${cell.targetPriority === p.id ? 'btn-blue' : 'btn-cream'} btn-compact" style="font-size:11px;">${escapeHtml(p.label)}</button>`,
                )
                .join('')}
            </div>
          </div>

          <button id="btn-modal-sell" class="btn-3d btn-red" style="width:100%;">${escapeHtml(t('combat:sellBtn', { gold: refund }))}</button>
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
            ${m.isVictory ? escapeHtml(t('ui:modals.resultVictory')) : escapeHtml(t('ui:modals.resultDefeat'))}
          </span>
          <div style="font-size:19px;font-weight:900;">${escapeHtml(r.title)}</div>

          ${
            m.mode === 'DAILY'
              ? `
            <div class="card-cream" style="display:flex;flex-direction:column;gap:4px;">
              <div style="font-size:12px;font-weight:900;color:#78350F;">${escapeHtml(appState.dailyChallenge.title)}</div>
              <div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;">
                <span class="pill" style="background:#0D9488;color:#FFFFFF;">#${appState.dailyChallenge.seed % 10000}</span>
                <span class="pill tabular-nums" style="background:#1E3A8A;color:#FFFFFF;">${escapeHtml(t('ui:modals.resultDailyScore', { score: formatCompact(dailyScore) }))}</span>
              </div>
            </div>
          `
              : ''
          }

          <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;">
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">Wave</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.wave}/${m.maxWaves}</div></div>
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">KO</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.enemiesDefeated}</div></div>
            <div class="card-cream" style="padding:8px;"><div style="font-size:10px;">Combos</div><div class="tabular-nums" style="font-size:14px;font-weight:900;">${m.reactionsTriggered}</div></div>
          </div>

          <div class="card-amber" style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
            <span class="pill">+${escapeHtml(t('ui:common.coins', { count: r.coins }))}</span>
            ${r.gems > 0 ? `<span class="pill" style="background:#1D4ED8;color:#FFFFFF;">+${escapeHtml(t('ui:common.gems', { count: r.gems }))}</span>` : ''}
            ${r.dust > 0 ? `<span class="pill">+${escapeHtml(t('ui:common.dust', { count: r.dust }))}</span>` : ''}
            ${r.tickets > 0 ? `<span class="pill" style="background:#F472B6;">+${escapeHtml(t('ui:common.tickets', { count: r.tickets }))}</span>` : ''}
            ${r.ratePct ? `<span class="pill">${r.ratePct}%</span>` : ''}
          </div>

          ${
            r.newGear
              ? `<div class="card-cream" style="font-size:12px;font-weight:900;"><span style="color:#BE123C;">${escapeHtml(r.newGear.name)} (${escapeHtml(getRarityLabel(r.newGear.rarity))})</span></div>`
              : ''
          }

          ${
            appState.towerLoopCountdownSec !== null
              ? `<div style="font-size:12px;font-weight:900;color:#78350F;">${escapeHtml(t('ui:modals.resultLoopCountdown', { sec: appState.towerLoopCountdownSec }))}</div>`
              : ''
          }

          <div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;">
            <button id="btn-result-lobby" class="btn-3d btn-cream">${escapeHtml(t('ui:modals.resultLobby'))}</button>
            <button id="btn-result-replay" class="btn-3d btn-green hud-stroke" style="font-size:16px;">${escapeHtml(t('ui:modals.resultAgain'))}</button>
          </div>
        </div>
      </div>
    `;
  }

  return '';
}
