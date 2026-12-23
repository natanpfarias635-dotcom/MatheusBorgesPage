"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Download, Globe, Plus, Search, X } from "lucide-react";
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

interface ExternalFoodRow {
  sourceCode: string;
  barcode: string;
  name: string;
  brand: string | null;
  category: string;
  source: "OPEN_FOOD_FACTS";
  kcalPer100g: number;
  proteinGPer100g: number;
  carbsGPer100g: number;
  fatGPer100g: number;
  fiberGPer100g: number;
  sodiumMgPer100g: number;
  baseUnit: "g" | "ml";
  portions: { label: string; gramsEquivalent: number; isDefault?: boolean }[];
}

export default function DoctorFoodsCatalogPage() {
  const [foods, setFoods] = useState<FoodRow[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("ALL");
  const [source, setSource] = useState("ALL");
  const [showCreate, setShowCreate] = useState(false);
  const [showExternal, setShowExternal] = useState(false);

  // Open Food Facts Brasil
  const [extQuery, setExtQuery] = useState("");
  const [extLoading, setExtLoading] = useState(false);
  const [extWarning, setExtWarning] = useState<string | null>(null);
  const [extResults, setExtResults] = useState<ExternalFoodRow[]>([]);
  const [importingCode, setImportingCode] = useState<string | null>(null);

  // Novo alimento manual da clínica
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

  const loadFoods = useCallback(
    async (offset = 0, append = false) => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (category !== "ALL") params.set("category", category);
      if (source !== "ALL") params.set("source", source);
      params.set("limit", "60");
      if (offset > 0) params.set("offset", String(offset));

      const res = await fetch(`/api/foods?${params.toString()}`);
      const json = await res.json();
      if (res.ok) {
        const list: FoodRow[] = json.foods || [];
        setFoods((prev) => (append ? [...prev, ...list] : list));
        setTotal(typeof json.total === "number" ? json.total : list.length);
        setHasMore(Boolean(json.hasMore));
      }
    },
    [q, category, source]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      loadFoods(0, false);
    }, 150);
    return () => clearTimeout(t);
  }, [loadFoods]);

  async function handleLoadMore() {
    setLoadingMore(true);
    try {
      await loadFoods(foods.length, true);
    } finally {
      setLoadingMore(false);
    }
  }

  async function handleSearchExternal(e: React.FormEvent) {
    e.preventDefault();
    if (extQuery.trim().length < 2) return;
    setExtLoading(true);
    setExtWarning(null);
    try {
      const res = await fetch(
        `/api/foods/external?q=${encodeURIComponent(extQuery.trim())}`
      );
      const json = await res.json();
      if (res.ok) {
        setExtResults(json.foods || []);
        if (json.warning) setExtWarning(json.warning);
      } else {
        setExtWarning(json.error || "Falha ao consultar Open Food Facts.");
      }
    } finally {
      setExtLoading(false);
    }
  }

  async function handleImportExternal(ext: ExternalFoodRow) {
    setImportingCode(ext.sourceCode);
    try {
      const res = await fetch("/api/foods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ext.name,
          brand: ext.brand,
          category: ext.category,
          source: "OPEN_FOOD_FACTS",
          sourceCode: ext.sourceCode,
          kcalPer100g: ext.kcalPer100g,
          proteinGPer100g: ext.proteinGPer100g,
          carbsGPer100g: ext.carbsGPer100g,
          fatGPer100g: ext.fatGPer100g,
          fiberGPer100g: ext.fiberGPer100g,
          sodiumMgPer100g: ext.sodiumMgPer100g,
          baseUnit: ext.baseUnit,
          portions: ext.portions,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setMsg(
          json.alreadyExisted
            ? `"${ext.name}" já estava cadastrado na base da clínica.`
            : `"${ext.name}" importado do Open Food Facts para a base global!`
        );
        loadFoods(0, false);
      }
    } finally {
      setImportingCode(null);
    }
  }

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
      loadFoods(0, false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Banco Nutricional (TACO / TBCA + Marcas)</h1>
          <p className="page-subtitle">
            Base completa TACO/UNICAMP + TBCA/USP com medidas caseiras, importação de rótulos (Open
            Food Facts) e cadastro da clínica
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setShowExternal((v) => !v);
              setShowCreate(false);
            }}
          >
            <Globe size={16} /> Importar marcas (Open Food Facts)
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setShowCreate((v) => !v);
              setShowExternal(false);
            }}
          >
            <Plus size={16} /> Novo alimento da clínica
          </button>
        </div>
      </div>

      {msg && (
        <div className="alert alert-success">
          <span>{msg}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setMsg(null)}
            style={{ padding: 4 }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      {showExternal && (
        <section className="card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <h2 className="card-title">Importar Produtos &amp; Marcas (Open Food Facts Brasil)</h2>
              <p className="card-subtitle">
                Busque suplementos, laticínios e alimentos industrializados por nome ou código de barras (EAN)
              </p>
            </div>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowExternal(false)}
            >
              <X size={16} />
            </button>
          </div>

          <form onSubmit={handleSearchExternal} style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              placeholder="Ex.: YoPRO, Whey Growth, Pão Pullman, Barra Bold ou código de barras..."
              value={extQuery}
              onChange={(e) => setExtQuery(e.target.value)}
            />
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={extLoading || extQuery.trim().length < 2}
              style={{ whiteSpace: "nowrap" }}
            >
              <Search size={15} /> {extLoading ? "Buscando..." : "Buscar online"}
            </button>
          </form>

          {extWarning && <div className="alert alert-warning">{extWarning}</div>}

          {extResults.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Produto / Marca</th>
                    <th>Por 100g / 100ml</th>
                    <th>Porção do rótulo</th>
                    <th>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {extResults.map((ext) => (
                    <tr key={ext.sourceCode}>
                      <td>
                        <strong>{ext.name}</strong>
                        <div className="hint">
                          {ext.category} · EAN {ext.barcode}
                        </div>
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        <strong>{ext.kcalPer100g} kcal</strong> · P {ext.proteinGPer100g}g · C{" "}
                        {ext.carbsGPer100g}g · G {ext.fatGPer100g}g
                      </td>
                      <td style={{ fontSize: 12 }}>
                        {ext.portions[0]?.label || "100g"}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-soft btn-sm"
                          disabled={importingCode === ext.sourceCode}
                          onClick={() => handleImportExternal(ext)}
                        >
                          <Download size={14} />{" "}
                          {importingCode === ext.sourceCode ? "Salvando..." : "Importar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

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
            placeholder="Pesquisar alimento por nome, preparo ou categoria (ex.: frango grelhado)..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 220 }}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="ALL">Todas as categorias</option>
          {FOOD_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          className="select"
          style={{ width: 190 }}
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="ALL">Todas as fontes</option>
          <option value="TACO">TACO (UNICAMP)</option>
          <option value="TBCA">TBCA (USP)</option>
          <option value="OPEN_FOOD_FACTS">Open Food Facts</option>
          <option value="CLINIC_CUSTOM">Clínica</option>
        </select>
      </div>

      <div className="hint" style={{ marginTop: -12 }}>
        Exibindo <strong>{foods.length.toLocaleString("pt-BR")}</strong> de{" "}
        <strong>{total.toLocaleString("pt-BR")}</strong> alimentos disponíveis na base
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

      {hasMore && !q.trim() && (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loadingMore}
            onClick={handleLoadMore}
          >
            {loadingMore
              ? "Carregando mais alimentos..."
              : `Carregar mais (${(total - foods.length).toLocaleString("pt-BR")} restantes)`}
          </button>
        </div>
      )}
    </div>
  );
}
