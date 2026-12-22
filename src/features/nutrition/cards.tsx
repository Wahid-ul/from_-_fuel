import type { ReactNode } from "react";
import { ArrowUpRight, Check, Clock3, Salad } from "lucide-react";
import type { Meal } from "../../types";

export function MacroCard({ label, current, target, unit, color, icon }: { label: string; current: number; target: number; unit: string; color: string; icon: ReactNode }) {
  const percent = Math.min(Math.round(current / target * 100), 100);
  const remaining = Math.max(target - current, 0);
  const over = Math.max(current - target, 0);
  return <div className="card macro-card">
    <div className="macro-card-top">{icon}<span className={`macro-percent ${color}-text`}>{percent}%</span></div>
    <div className="macro-label">{label}</div><div className="macro-amount"><strong>{current}</strong><span> / {target} {unit}</span></div>
    <div className={`macro-track ${color}-track`}><span style={{ width: `${percent}%` }} /></div>
    <div className="macro-remaining">{remaining ? <><strong>{remaining} {unit}</strong> to go</> : over ? <><strong>{over} {unit}</strong> over goal</> : <><Check size={13} /> Goal reached</>}</div>
  </div>;
}

export function BalanceRow({ label, current, target, unit, color }: { label: string; current: number; target: number; unit: string; color: string }) {
  const percentage = Math.max(0, Math.min(Math.round(current / target * 100), 100));
  const remaining = Math.max(target - current, 0);
  return <div className="balance-row">
    <div className="balance-label"><span>{label}</span><strong>{current}<small> / {target} {unit}</small></strong></div>
    <div className={`balance-track ${color}-balance`}><span style={{ width: `${percentage}%` }} /></div>
    <div className="balance-sub">{remaining ? `${remaining} ${unit} to goal` : "Daily goal reached"}</div>
  </div>;
}

export function MealRow({ meal }: { meal: Meal }) {
  return <div className="meal-row">
    <div className="meal-thumb"><Salad size={19} /></div>
    <div className="meal-name"><strong>{meal.name}</strong><span><Clock3 size={12} /> {meal.time}{meal.isEstimate && <i className="estimate-badge">AI estimate</i>}</span></div>
    <div className="meal-macros"><strong>{meal.calories} <small>kcal</small></strong><span>P {meal.protein}g <i /> C {meal.carbs}g <i /> F {meal.fat}g</span></div>
    <button className="meal-more" aria-label={`View ${meal.name}`}><ArrowUpRight size={15} /></button>
  </div>;
}
