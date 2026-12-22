"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { FOOD_CATEGORIES } from "@/lib/constants";

interface FoodRow {
  id: string;
  name: string;
  brand: string | null;
  category: string;
  source: string;
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  baseUnit: string;
  portions: { id: string; label: string; gramsEquivalent: number }[];
}

export default function DoctorFoodsCatalogPage() {
  const [foods, setFoods] = useState<FoodRow[]>([]);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [cat, setCat] = useState<string>("Suplementos e Bebidas");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [carbs, setCarbs] = useState("");
  const [fat, setFat] = useState("");
  const [portionLabel, setPortionLabel] = useState("Scoop / Porção");
  const [portionGrams, setPortionGrams] = useState("30");
  const [msg, setMsg] = useState<string | null>(null);

  const loadFoods = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (category !== "ALL") params.set("category", category);
    const res = await fetch(`/api/foods?${params.toString()}`);
    const json = await res.json();
    if (res.ok) setFoods(json.foods || []);
  }, [q, category]);

  useEffect(() => {
    const t = setTimeout(loadFoods, 150);
    return () => clearTimeout(t);
  }, [loadFoods]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/foods", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        brand: brand || null,
        category: cat,
        kcalPer100g: Number(kcal),
        proteinGPer100g: Number(protein),
        carbsGPer100g: Number(carbs),
        fatGPer100g: Number(fat),
        portions: [
          {
            label: `${portionLabel} (${portionGrams}g)`,
            gramsEquivalent: Number(portionGrams),
            isDefault: true,
          },
        ],
      }),
    });
    if (res.ok) {
      setShowCreate(false);
      setName("");
      setBrand("");
      setKcal("");
      setProtein("");
      setCarbs("");
      setFat("");
      setMsg("Alimento global cadastrado na base da clínica!");
      loadFoods();
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Banco Nutricional (TACO / TBCA + Clínica)</h1>
          <p className="page-subtitle">
            Consulte alimentos e medidas caseiras ou cadastre suplementos e itens personalizados da
            clínica
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCreate((v) => !v)}
        >
          <Plus size={16} /> Novo alimento da clínica
        </button>
      </div>

      {msg && <div className="alert alert-success">{msg}</div>}

      {showCreate && (
        <form onSubmit={handleCreate} className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="card-title">Cadastrar Alimento / Suplemento Global</h2>
          <div className="grid-3">
            <div className="field">
              <label className="label">Nome *</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Marca</label>
              <input className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Categoria</label>
              <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}>
                {FOOD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid-4">
            <div className="field">
              <label className="label">Kcal / 100g</label>
              <input type="number" step="0.1" required className="input" value={kcal} onChange={(e) => setKcal(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Proteína (g/100g)</label>
              <input type="number" step="0.1" required className="input" value={protein} onChange={(e) => setProtein(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Carbo (g/100g)</label>
              <input type="number" step="0.1" required className="input" value={carbs} onChange={(e) => setCarbs(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Gordura (g/100g)</label>
              <input type="number" step="0.1" required className="input" value={fat} onChange={(e) => setFat(e.target.value)} />
            </div>
          </div>

          <div className="grid-2">
            <div className="field">
              <label className="label">Medida caseira padrão</label>
              <input className="input" required value={portionLabel} onChange={(e) => setPortionLabel(e.target.value)} />
            </div>
            <div className="field">
              <label className="label">Equivalente em gramas</label>
              <input type="number" required className="input" value={portionGrams} onChange={(e) => setPortionGrams(e.target.value)} />
            </div>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm">Salvar alimento</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowCreate(false)}>Cancelar</button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: 1, minWidth: 240 }}>
          <Search size={15} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-muted)" }} />
          <input
            className="input"
            style={{ paddingLeft: 34 }}
            placeholder="Pesquisar alimento por nome ou categoria..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 240 }}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="ALL">Todas as categorias</option>
          {FOOD_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Alimento</th>
              <th>Fonte</th>
              <th>Por 100g / 100ml</th>
              <th>Medidas Caseiras</th>
            </tr>
          </thead>
          <tbody>
            {foods.map((f) => (
              <tr key={f.id}>
                <td>
                  <strong>{f.name}</strong>
                  <div className="hint">{f.category}</div>
                </td>
                <td>
                  <span className="badge badge-neutral">{f.source}</span>
                </td>
                <td className="mono" style={{ fontSize: 12 }}>
                  <strong>{f.kcalPer100g} kcal</strong> · P {f.proteinGPer100g}g · C{" "}
                  {f.carbsGPer100g}g · G {f.fatGPer100g}g
                </td>
                <td style={{ fontSize: 12, color: "var(--ink-secondary)" }}>
                  {f.portions.map((p) => p.label).join(" · ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
