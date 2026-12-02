"use client";

import { useState, useEffect } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { SolutionPattern } from "./SolutionPatternCard";
import AutocompleteInput, { TECH_STACK_SUGGESTIONS, RISK_SUGGESTIONS, WHEN_TO_USE_SUGGESTIONS, WHEN_TO_AVOID_SUGGESTIONS } from "./AutocompleteInput";

interface Props {
  pattern?: SolutionPattern | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Partial<SolutionPattern>) => void;
}

export default function SolutionPatternModal({ pattern, isOpen, onClose, onSave }: Props) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState({
    name: '',
    description: '',
    industry: '',
    company_size: '',
    maturity_level: '',
    typical_triggers: [''],
    technology_stack: [''],
    integration_model: '',
    cloud_providers: [] as string[],
    complexity_level: 'medium',
    risks: [{ name: '', severity: 'medium', mitigation: '' }] as { name: string; severity: string; mitigation: string }[],
    when_to_use: [''],
    when_to_avoid: [''],
    deal_size_low: '',
    deal_size_high: '',
    currency: 'EUR',
    margin_target: '',
    cost_breakdown: {} as Record<string, string>,
    competitor_price_low: '',
    competitor_price_high: '',
    team_composition: [{ role: '', count: '1', skills: '' }] as { role: string; count: string; skills: string }[],
    effort_estimation: {} as Record<string, string>,
    total_duration: '',
    required_skills: [''],
    experts: [{ name: '', role: '', email: '' }] as { name: string; role: string; email: string }[],
    tags: '',
    status: 'draft',
  });

  useEffect(() => {
    if (pattern) {
      setForm({
        name: pattern.name || '',
        description: pattern.description || '',
        industry: pattern.industry || '',
        company_size: pattern.company_size || '',
        maturity_level: pattern.maturity_level || '',
        typical_triggers: pattern.typical_triggers?.length ? pattern.typical_triggers : [''],
        technology_stack: pattern.technology_stack?.length ? pattern.technology_stack : [''],
        integration_model: pattern.integration_model || '',
        cloud_providers: pattern.cloud_providers || [],
        complexity_level: pattern.complexity_level || 'medium',
        risks: pattern.risks?.length ? pattern.risks.map(r => ({ name: r.name, severity: r.severity, mitigation: r.mitigation })) : [{ name: '', severity: 'medium', mitigation: '' }],
        when_to_use: pattern.when_to_use?.length ? pattern.when_to_use : [''],
        when_to_avoid: pattern.when_to_avoid?.length ? pattern.when_to_avoid : [''],
        deal_size_low: pattern.deal_size_low?.toString() || '',
        deal_size_high: pattern.deal_size_high?.toString() || '',
        currency: pattern.currency || 'EUR',
        margin_target: pattern.margin_target?.toString() || '',
        cost_breakdown: Object.fromEntries(Object.entries(pattern.cost_breakdown || {}).map(([k, v]) => [k, v.toString()])),
        competitor_price_low: pattern.competitor_price_low?.toString() || '',
        competitor_price_high: pattern.competitor_price_high?.toString() || '',
        team_composition: pattern.team_composition?.length ? pattern.team_composition.map(t => ({ role: t.role, count: t.count.toString(), skills: t.skills || '' })) : [{ role: '', count: '1', skills: '' }],
        effort_estimation: pattern.effort_estimation || {},
        total_duration: pattern.total_duration || '',
        required_skills: pattern.required_skills?.length ? pattern.required_skills : [''],
        experts: pattern.experts?.length ? pattern.experts.map(e => ({ name: e.name, role: e.role, email: e.email || '' })) : [{ name: '', role: '', email: '' }],
        tags: pattern.tags?.join(', ') || '',
        status: pattern.status || 'draft',
      });
    } else {
      setStep(0);
    }
  }, [pattern, isOpen]);

  const handleSave = () => {
    if (!form.name) return;
    const data = {
      name: form.name,
      description: form.description || undefined,
      industry: form.industry || undefined,
      company_size: form.company_size || undefined,
      maturity_level: form.maturity_level || undefined,
      typical_triggers: form.typical_triggers.filter(Boolean),
      technology_stack: form.technology_stack.filter(Boolean),
      integration_model: form.integration_model || undefined,
      cloud_providers: form.cloud_providers,
      complexity_level: form.complexity_level,
      risks: form.risks.filter(r => r.name),
      when_to_use: form.when_to_use.filter(Boolean),
      when_to_avoid: form.when_to_avoid.filter(Boolean),
      deal_size_low: form.deal_size_low ? Number.parseFloat(form.deal_size_low) : undefined,
      deal_size_high: form.deal_size_high ? Number.parseFloat(form.deal_size_high) : undefined,
      currency: form.currency,
      margin_target: form.margin_target ? Number.parseFloat(form.margin_target) : undefined,
      cost_breakdown: Object.fromEntries(Object.entries(form.cost_breakdown).filter(([, v]) => v).map(([k, v]) => [k, Number.parseFloat(v)])),
      competitor_price_low: form.competitor_price_low ? Number.parseFloat(form.competitor_price_low) : undefined,
      competitor_price_high: form.competitor_price_high ? Number.parseFloat(form.competitor_price_high) : undefined,
      team_composition: form.team_composition.filter(t => t.role).map(t => ({ role: t.role, count: Number.parseInt(t.count) || 1, ...(t.skills ? { skills: t.skills } : {}) })),
      effort_estimation: form.effort_estimation,
      total_duration: form.total_duration || undefined,
      required_skills: form.required_skills.filter(Boolean),
      experts: form.experts.filter(e => e.name).map(e => ({ name: e.name, role: e.role, ...(e.email ? { email: e.email } : {}) })),
      tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
      status: form.status,
    };
    onSave(data as Partial<SolutionPattern>);
    onClose();
  };

  if (!isOpen) return null;

  const inputClass = "w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white";
  const labelClass = "block text-xs font-medium text-slate-700 mb-1";

  const steps = [
    { title: 'Solution Context', desc: 'Name, industry, triggers' },
    { title: 'Architecture', desc: 'Stack, providers, risks' },
    { title: 'Commercial', desc: 'Pricing, margins, costs' },
    { title: 'Delivery', desc: 'Team, effort, skills' },
    { title: 'Experts & Tags', desc: 'People, metadata' },
  ];

  const toggleProvider = (p: string) => {
    setForm(f => ({
      ...f,
      cloud_providers: f.cloud_providers.includes(p)
        ? f.cloud_providers.filter(x => x !== p)
        : [...f.cloud_providers, p],
    }));
  };

  const addArrayItem = (field: 'typical_triggers' | 'technology_stack' | 'when_to_use' | 'when_to_avoid' | 'required_skills') => {
    setForm(f => ({ ...f, [field]: [...f[field], ''] }));
  };

  const updateArrayItem = (field: 'typical_triggers' | 'technology_stack' | 'when_to_use' | 'when_to_avoid' | 'required_skills', i: number, val: string) => {
    setForm(f => {
      const arr = [...f[field]];
      arr[i] = val;
      return { ...f, [field]: arr };
    });
  };

  const removeArrayItem = (field: 'typical_triggers' | 'technology_stack' | 'when_to_use' | 'when_to_avoid' | 'required_skills', i: number) => {
    setForm(f => ({ ...f, [field]: f[field].filter((_, idx) => idx !== i) }));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl w-full max-w-3xl mx-4 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-bold text-slate-900">{pattern ? 'Edit Solution Pattern' : 'New Solution Pattern'}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{steps[step]?.title} — {steps[step]?.desc}</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-100 rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        {/* Step indicators */}
        <div className="flex px-5 pt-3 gap-1">
          {steps.map((_s, i) => (
            <button key={i} onClick={() => setStep(i)} className={`flex-1 h-1.5 rounded-full transition-colors ${i <= step ? 'bg-amber-500' : 'bg-slate-200'}`} />
          ))}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Step 0: Solution Context */}
          {step === 0 && (
            <>
              <div>
                <label className={labelClass}>Pattern Name *</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={inputClass} placeholder="e.g., AI-Ready Data Platform" />
              </div>
              <div>
                <label className={labelClass}>Description</label>
                <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} className={inputClass} placeholder="Business context and what this pattern solves..." />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Industry</label>
                  <input value={form.industry} onChange={e => setForm(f => ({ ...f, industry: e.target.value }))} className={inputClass} placeholder="e.g., Banking" />
                </div>
                <div>
                  <label className={labelClass}>Company Size</label>
                  <select value={form.company_size} onChange={e => setForm(f => ({ ...f, company_size: e.target.value }))} className={inputClass}>
                    <option value="">Select...</option>
                    <option value="startup">Startup</option>
                    <option value="small">Small</option>
                    <option value="medium">Medium</option>
                    <option value="large">Large</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Maturity Level</label>
                  <select value={form.maturity_level} onChange={e => setForm(f => ({ ...f, maturity_level: e.target.value }))} className={inputClass}>
                    <option value="">Select...</option>
                    <option value="startup">Startup</option>
                    <option value="growing">Growing</option>
                    <option value="mature">Mature</option>
                    <option value="legacy">Legacy</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>Typical Triggers</label>
                {form.typical_triggers.map((t, i) => (
                  <div key={i} className="flex gap-2 mb-1.5">
                    <input value={t} onChange={e => updateArrayItem('typical_triggers', i, e.target.value)} className={inputClass} placeholder="e.g., Digital transformation" />
                    {form.typical_triggers.length > 1 && (
                      <button onClick={() => removeArrayItem('typical_triggers', i)} className="p-2 text-red-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                ))}
                <button onClick={() => addArrayItem('typical_triggers')} className="text-xs text-amber-600 hover:text-amber-700 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add trigger</button>
              </div>
            </>
          )}

          {/* Step 1: Architecture */}
          {step === 1 && (
            <>
              <div>
                <label className={labelClass}>Cloud Providers</label>
                <div className="flex gap-2">
                  {['gcp', 'aws', 'azure'].map(p => (
                    <button key={p} onClick={() => toggleProvider(p)} className={`px-4 py-2 text-xs font-medium rounded-lg border transition-colors ${form.cloud_providers.includes(p) ? 'bg-amber-100 border-amber-300 text-amber-800' : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'}`}>
                      {p.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className={labelClass}>Technology Stack</label>
                {form.technology_stack.map((t, i) => (
                  <div key={i} className="flex gap-2 mb-1.5">
                    <AutocompleteInput value={t} onChange={val => updateArrayItem('technology_stack', i, val)} suggestions={TECH_STACK_SUGGESTIONS} placeholder="Type to search services..." className={inputClass} />
                    {form.technology_stack.length > 1 && (
                      <button onClick={() => removeArrayItem('technology_stack', i)} className="p-2 text-red-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                ))}
                <button onClick={() => addArrayItem('technology_stack')} className="text-xs text-amber-600 hover:text-amber-700 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add technology</button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Integration Model</label>
                  <input value={form.integration_model} onChange={e => setForm(f => ({ ...f, integration_model: e.target.value }))} className={inputClass} placeholder="e.g., Event-driven" />
                </div>
                <div>
                  <label className={labelClass}>Complexity Level</label>
                  <select value={form.complexity_level} onChange={e => setForm(f => ({ ...f, complexity_level: e.target.value }))} className={inputClass}>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>Risks</label>
                {form.risks.map((r, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] gap-2 mb-2">
                    <AutocompleteInput value={r.name} onChange={val => { const risks = [...form.risks]; risks[i] = { ...risks[i]!, name: val }; setForm(f => ({ ...f, risks })); }} suggestions={RISK_SUGGESTIONS} placeholder="Type to search risks..." className={inputClass} />
                    <select value={r.severity} onChange={e => { const risks = [...form.risks]; risks[i] = { ...risks[i]!, severity: e.target.value }; setForm(f => ({ ...f, risks })); }} className={inputClass + " w-24"}>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                    <input value={r.mitigation} onChange={e => { const risks = [...form.risks]; risks[i] = { ...risks[i]!, mitigation: e.target.value }; setForm(f => ({ ...f, risks })); }} className={inputClass} placeholder="Mitigation" />
                    {form.risks.length > 1 && (
                      <button onClick={() => setForm(f => ({ ...f, risks: f.risks.filter((_, idx) => idx !== i) }))} className="p-2 text-red-400 hover:text-red-600"><Trash2 className="w-3.5 h-3.5" /></button>
                    )}
                  </div>
                ))}
                <button onClick={() => setForm(f => ({ ...f, risks: [...f.risks, { name: '', severity: 'medium', mitigation: '' }] }))} className="text-xs text-amber-600 hover:text-amber-700 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add risk</button>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className={labelClass}>When to Use</label>
                  {form.when_to_use.map((w, i) => (
                    <div key={i} className="flex gap-2 mb-1.5">
                      <AutocompleteInput value={w} onChange={val => updateArrayItem('when_to_use', i, val)} suggestions={WHEN_TO_USE_SUGGESTIONS} placeholder="Type to search use cases..." className={inputClass} />
                      {form.when_to_use.length > 1 && <button onClick={() => removeArrayItem('when_to_use', i)} className="p-2 text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                  <button onClick={() => addArrayItem('when_to_use')} className="text-xs text-green-600 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add</button>
                </div>
                <div>
                  <label className={labelClass}>When to Avoid</label>
                  {form.when_to_avoid.map((w, i) => (
                    <div key={i} className="flex gap-2 mb-1.5">
                      <AutocompleteInput value={w} onChange={val => updateArrayItem('when_to_avoid', i, val)} suggestions={WHEN_TO_AVOID_SUGGESTIONS} placeholder="Type to search scenarios..." className={inputClass} />
                      {form.when_to_avoid.length > 1 && <button onClick={() => removeArrayItem('when_to_avoid', i)} className="p-2 text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                    </div>
                  ))}
                  <button onClick={() => addArrayItem('when_to_avoid')} className="text-xs text-red-600 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add</button>
                </div>
              </div>
            </>
          )}

          {/* Step 2: Commercial */}
          {step === 2 && (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Deal Size Low</label>
                  <input type="number" value={form.deal_size_low} onChange={e => setForm(f => ({ ...f, deal_size_low: e.target.value }))} className={inputClass} placeholder="400000" />
                </div>
                <div>
                  <label className={labelClass}>Deal Size High</label>
                  <input type="number" value={form.deal_size_high} onChange={e => setForm(f => ({ ...f, deal_size_high: e.target.value }))} className={inputClass} placeholder="2500000" />
                </div>
                <div>
                  <label className={labelClass}>Currency</label>
                  <select value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))} className={inputClass}>
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                    <option value="GBP">GBP (£)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className={labelClass}>Margin Target (%)</label>
                <input type="number" value={form.margin_target} onChange={e => setForm(f => ({ ...f, margin_target: e.target.value }))} className={inputClass} placeholder="35" />
              </div>
              <div>
                <label className={labelClass}>Cost Breakdown</label>
                {['architecture_design', 'implementation', 'operations', 'testing', 'project_management'].map(key => (
                  <div key={key} className="flex items-center gap-3 mb-2">
                    <span className="text-xs text-slate-600 w-36 capitalize">{key.replace(/_/g, ' ')}</span>
                    <input type="number" value={form.cost_breakdown[key] || ''} onChange={e => setForm(f => ({ ...f, cost_breakdown: { ...f.cost_breakdown, [key]: e.target.value } }))} className={inputClass} placeholder="0" />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Competitor Price Low</label>
                  <input type="number" value={form.competitor_price_low} onChange={e => setForm(f => ({ ...f, competitor_price_low: e.target.value }))} className={inputClass} placeholder="500000" />
                </div>
                <div>
                  <label className={labelClass}>Competitor Price High</label>
                  <input type="number" value={form.competitor_price_high} onChange={e => setForm(f => ({ ...f, competitor_price_high: e.target.value }))} className={inputClass} placeholder="900000" />
                </div>
              </div>
            </>
          )}

          {/* Step 3: Delivery */}
          {step === 3 && (
            <>
              <div>
                <label className={labelClass}>Team Composition</label>
                {form.team_composition.map((t, i) => (
                  <div key={i} className="grid grid-cols-[1fr_60px_1fr_auto] gap-2 mb-2">
                    <input value={t.role} onChange={e => { const tc = [...form.team_composition]; tc[i] = { ...tc[i]!, role: e.target.value }; setForm(f => ({ ...f, team_composition: tc })); }} className={inputClass} placeholder="Role" />
                    <input type="number" value={t.count} onChange={e => { const tc = [...form.team_composition]; tc[i] = { ...tc[i]!, count: e.target.value }; setForm(f => ({ ...f, team_composition: tc })); }} className={inputClass} placeholder="#" />
                    <input value={t.skills} onChange={e => { const tc = [...form.team_composition]; tc[i] = { ...tc[i]!, skills: e.target.value }; setForm(f => ({ ...f, team_composition: tc })); }} className={inputClass} placeholder="Key skills" />
                    {form.team_composition.length > 1 && <button onClick={() => setForm(f => ({ ...f, team_composition: f.team_composition.filter((_, idx) => idx !== i) }))} className="p-2 text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                ))}
                <button onClick={() => setForm(f => ({ ...f, team_composition: [...f.team_composition, { role: '', count: '1', skills: '' }] }))} className="text-xs text-amber-600 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add role</button>
              </div>
              <div>
                <label className={labelClass}>Effort Estimation</label>
                {['discovery', 'architecture', 'implementation', 'testing', 'go_live'].map(phase => (
                  <div key={phase} className="flex items-center gap-3 mb-2">
                    <span className="text-xs text-slate-600 w-28 capitalize">{phase.replace(/_/g, ' ')}</span>
                    <input value={form.effort_estimation[phase] || ''} onChange={e => setForm(f => ({ ...f, effort_estimation: { ...f.effort_estimation, [phase]: e.target.value } }))} className={inputClass} placeholder="e.g., 3 weeks" />
                  </div>
                ))}
              </div>
              <div>
                <label className={labelClass}>Total Duration</label>
                <input value={form.total_duration} onChange={e => setForm(f => ({ ...f, total_duration: e.target.value }))} className={inputClass} placeholder="e.g., 7 months" />
              </div>
              <div>
                <label className={labelClass}>Required Skills</label>
                {form.required_skills.map((s, i) => (
                  <div key={i} className="flex gap-2 mb-1.5">
                    <input value={s} onChange={e => updateArrayItem('required_skills', i, e.target.value)} className={inputClass} placeholder="e.g., Cloud architecture" />
                    {form.required_skills.length > 1 && <button onClick={() => removeArrayItem('required_skills', i)} className="p-2 text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                ))}
                <button onClick={() => addArrayItem('required_skills')} className="text-xs text-amber-600 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add skill</button>
              </div>
            </>
          )}

          {/* Step 4: Experts & Tags */}
          {step === 4 && (
            <>
              <div>
                <label className={labelClass}>Subject-Matter Experts</label>
                {form.experts.map((e, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] gap-2 mb-2">
                    <input value={e.name} onChange={ev => { const ex = [...form.experts]; ex[i] = { ...ex[i]!, name: ev.target.value }; setForm(f => ({ ...f, experts: ex })); }} className={inputClass} placeholder="Name" />
                    <input value={e.role} onChange={ev => { const ex = [...form.experts]; ex[i] = { ...ex[i]!, role: ev.target.value }; setForm(f => ({ ...f, experts: ex })); }} className={inputClass} placeholder="Role/Specialty" />
                    <input value={e.email} onChange={ev => { const ex = [...form.experts]; ex[i] = { ...ex[i]!, email: ev.target.value }; setForm(f => ({ ...f, experts: ex })); }} className={inputClass} placeholder="Email" />
                    {form.experts.length > 1 && <button onClick={() => setForm(f => ({ ...f, experts: f.experts.filter((_, idx) => idx !== i) }))} className="p-2 text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>}
                  </div>
                ))}
                <button onClick={() => setForm(f => ({ ...f, experts: [...f.experts, { name: '', role: '', email: '' }] }))} className="text-xs text-amber-600 flex items-center gap-1 mt-1"><Plus className="w-3 h-3" /> Add expert</button>
              </div>
              <div>
                <label className={labelClass}>Tags (comma-separated)</label>
                <input value={form.tags} onChange={e => setForm(f => ({ ...f, tags: e.target.value }))} className={inputClass} placeholder="e.g., modernization, banking, event-driven" />
              </div>
              <div>
                <label className={labelClass}>Status</label>
                <select value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value }))} className={inputClass}>
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between p-5 border-t border-slate-200">
          <button onClick={() => step > 0 ? setStep(step - 1) : onClose()} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">
            {step > 0 ? 'Back' : 'Cancel'}
          </button>
          <div className="flex gap-2">
            {step < steps.length - 1 ? (
              <button onClick={() => setStep(step + 1)} disabled={!form.name} className="px-5 py-2 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 font-medium">
                Next
              </button>
            ) : (
              <button onClick={handleSave} disabled={!form.name} className="px-5 py-2 text-sm bg-amber-600 text-white rounded-lg hover:bg-amber-700 disabled:opacity-50 font-medium">
                {pattern ? 'Save Changes' : 'Create Pattern'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
