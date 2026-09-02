import { useState, useEffect, useRef } from "react";
import { Pipette, Plus, Trash2 } from "lucide-react";

const PRESETS = [
  '#002147', '#1e40af', '#3b82f6', '#1d4ed8', // Blues
  '#0f766e', '#10b981', '#047857', '#065f46', // Greens/Teals
  '#991b1b', '#ef4444', '#dc2626', '#b91c1c', // Reds
  '#4c1d95', '#8b5cf6', '#7c3aed', '#6d28d9', // Purples
  '#b45309', '#78350f', '#d97706', '#f59e0b', // Yellows/Ambers
  '#c2410c', '#ea580c', '#e11d48', '#be123c', // Oranges/Roses
];

interface ColorSelectorProps {
  label: string;
  selectedColor: string;
  onChange: (color: string) => void;
  presets: string[];
}

function ColorSelector({ label, selectedColor, onChange, presets }: ColorSelectorProps) {
  const colorPickerRef = useRef<HTMLInputElement>(null);
  const isCustomColor = !presets.map(c => c.toLowerCase()).includes(selectedColor.toLowerCase());

  return (
    <div className="space-y-2 text-left">
      <label className="block text-xs font-bold uppercase tracking-widest text-slate-500">
        {label}
      </label>
      
      <input
        type="color"
        ref={colorPickerRef}
        value={selectedColor}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
      />

      <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-9 gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100">
        {presets.map(color => (
          <button
            key={color}
            type="button"
            onClick={() => onChange(color)}
            className={`w-10 h-10 rounded-full border-2 transition-all ${
              selectedColor.toLowerCase() === color.toLowerCase() 
                ? 'border-yellow-400 scale-110 shadow-md ring-2 ring-yellow-400/20' 
                : 'border-white hover:scale-105 hover:shadow-sm'
            }`}
            style={{ backgroundColor: color }}
            title={color}
          />
        ))}

        {/* Custom color picker activator button */}
        <button
          type="button"
          onClick={() => colorPickerRef.current?.click()}
          className={`w-10 h-10 rounded-full border-2 flex items-center justify-center transition-all ${
            isCustomColor 
              ? 'border-yellow-400 scale-110 shadow-md ring-2 ring-yellow-400/20' 
              : 'border-dashed border-slate-300 bg-white hover:border-slate-400 hover:scale-105'
          }`}
          style={{ backgroundColor: isCustomColor ? selectedColor : undefined }}
          title="Custom Color"
        >
          <Pipette className={`h-4 w-4 ${isCustomColor ? 'text-white drop-shadow' : 'text-slate-500'}`} />
        </button>
      </div>

      {isCustomColor && (
        <p className="text-xs text-slate-500 text-right font-medium animate-in fade-in duration-200">
          Selected Custom Color: <span className="font-bold text-slate-800 uppercase">{selectedColor}</span>
        </p>
      )}
    </div>
  );
}

export function SetupWizard() {
  const [step, setStep] = useState(1);
  const [isVisible, setIsVisible] = useState(false);
  const totalSteps = 5;

  const [formData, setFormData] = useState({
    theme_color: "#002147",
    theme_secondary: "#ffd700",
    academic_year: "2026/2027",
    term: "First Term",
    sub_term: "", // Optional sub-term (e.g. "Mid-Term")
    classes: [
      { id: 1, name: "JSS 1", arms: "A, B" }
    ] as Array<{ id: number; name: string; arms: string }>,
    subjects: ["Mathematics", "English Language"] as string[],
  });

  // Check if wizard should show
  useEffect(() => {
    const hasCompletedSetup = localStorage.getItem("omr_setup_completed");
    if (!hasCompletedSetup) {
      setIsVisible(true);
    }
  }, []);

  const handleNext = () => {
    if (step < totalSteps) {
      setStep(step + 1);
    } else {
      handleComplete();
    }
  };

  const handleComplete = () => {
    localStorage.setItem("omr_setup_completed", "true");
    setIsVisible(false);
    // Refresh to clear wizard overlay and show full dashboard
    window.location.reload();
  };

  const addClassRow = () => {
    setFormData({
      ...formData,
      classes: [...formData.classes, { id: Date.now(), name: "", arms: "A, B" }]
    });
  };

  const removeClassRow = (id: number) => {
    if (formData.classes.length > 1) {
      setFormData({
        ...formData,
        classes: formData.classes.filter(c => c.id !== id)
      });
    }
  };

  const addSubjectRow = () => {
    setFormData({
      ...formData,
      subjects: [...formData.subjects, ""]
    });
  };

  const removeSubjectRow = (idx: number) => {
    if (formData.subjects.length > 1) {
      setFormData({
        ...formData,
        subjects: formData.subjects.filter((_, i) => i !== idx)
      });
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity" />

      {/* Modal */}
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl relative z-10 overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header */}
        <div className="bg-[#002147] text-white px-6 py-4 flex items-center justify-between">
          <h2 className="text-xl font-bold">Workspace Setup</h2>
          <div className="text-sm text-blue-200">
            Step {step} of {totalSteps}
          </div>
        </div>
        
        {/* Progress bar */}
        <div className="h-1 bg-blue-900 w-full">
          <div 
            className="h-full bg-yellow-400 transition-all duration-500 ease-out"
            style={{ width: `${(step / totalSteps) * 100}%` }}
          />
        </div>

        {/* Content area */}
        <div className="p-6 sm:p-8 flex-1 overflow-y-auto">
          
          {step === 1 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-6">
              <div className="text-center mb-6">
                <div className="text-5xl mb-3">🎉</div>
                <h3 className="text-2xl font-bold text-slate-900 mb-1">Welcome to GenAlpha OMR</h3>
                <p className="text-slate-600 text-sm">Let's get your school's workspace configured so you can start generating exams.</p>
              </div>

              <ColorSelector
                label="Primary Theme Color"
                selectedColor={formData.theme_color}
                onChange={(color) => setFormData({ ...formData, theme_color: color })}
                presets={PRESETS}
              />
            </div>
          )}

          {step === 2 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300 space-y-6">
              <div className="text-center mb-6">
                <div className="text-5xl mb-3">🎨</div>
                <h3 className="text-2xl font-bold text-slate-900 mb-1">Secondary Brand Color</h3>
                <p className="text-slate-600 text-sm">Choose an accent or secondary brand color for highlights, details, and borders.</p>
              </div>

              <ColorSelector
                label="Secondary Theme Color"
                selectedColor={formData.theme_secondary}
                onChange={(color) => setFormData({ ...formData, theme_secondary: color })}
                presets={PRESETS}
              />
            </div>
          )}

          {step === 3 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
              <h3 className="text-xl font-bold text-slate-900 mb-6">Current Academic Session</h3>
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-medium text-slate-700">Academic Year</label>
                  <input
                    type="text"
                    value={formData.academic_year}
                    onChange={e => setFormData({...formData, academic_year: e.target.value})}
                    className="mt-1 block w-full px-4 py-2 border border-slate-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g. 2026/2027"
                  />
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Current Term</label>
                    <select
                      value={formData.term}
                      onChange={e => setFormData({...formData, term: e.target.value})}
                      className="mt-1 block w-full px-4 py-2 border border-slate-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500"
                    >
                      <option>First Term</option>
                      <option>Second Term</option>
                      <option>Third Term</option>
                    </select>
                  </div>
                  
                  <div className="pt-1 animate-in fade-in duration-200">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="enable-sub-term"
                        checked={formData.sub_term === "Mid-Term"}
                        onChange={e => setFormData({
                          ...formData,
                          sub_term: e.target.checked ? "Mid-Term" : ""
                        })}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                      <label htmlFor="enable-sub-term" className="text-sm font-semibold text-slate-700 cursor-pointer select-none">
                        This is a Mid-Term session (Optional)
                      </label>
                    </div>
                    <p className="text-[11px] text-slate-400 ml-6 mt-0.5">
                      Enable this if you are configuring the workspace specifically for Mid-Term exam activities.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Configure Classes & Arms</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Create your classes and specify optional arms (e.g. A, B or Gold, Silver).</p>
                </div>
                <button
                  type="button"
                  onClick={addClassRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Class
                </button>
              </div>

              <div className="space-y-4 max-h-[45vh] overflow-y-auto pr-1">
                {formData.classes.map((cls, idx) => (
                  <div key={cls.id} className="flex gap-3 items-end p-4 bg-slate-50 rounded-xl border border-slate-100 relative group animate-in fade-in duration-200">
                    <div className="flex-1 space-y-1 text-left">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Class Name</label>
                      <input
                        type="text"
                        required
                        value={cls.name}
                        onChange={e => {
                          const updated = [...formData.classes];
                          updated[idx].name = e.target.value;
                          setFormData({ ...formData, classes: updated });
                        }}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm font-medium bg-white"
                        placeholder="e.g. JSS 1"
                      />
                    </div>
                    
                    <div className="flex-1 space-y-1 text-left">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-400">Arms (Comma separated)</label>
                      <input
                        type="text"
                        value={cls.arms}
                        onChange={e => {
                          const updated = [...formData.classes];
                          updated[idx].arms = e.target.value;
                          setFormData({ ...formData, classes: updated });
                        }}
                        className="w-full px-3 py-1.5 border border-slate-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm font-medium bg-white"
                        placeholder="e.g. A, B, C"
                      />
                    </div>

                    {formData.classes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeClassRow(cls.id)}
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors mb-0.5"
                        title="Delete Class"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="animate-in fade-in slide-in-from-right-4 duration-300">
              <div className="flex justify-between items-center mb-4">
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Add Subjects</h3>
                  <p className="text-xs text-slate-500 mt-0.5">List the subjects offered by your classes in this session.</p>
                </div>
                <button
                  type="button"
                  onClick={addSubjectRow}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-bold transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Subject
                </button>
              </div>

              <div className="space-y-3 max-h-[45vh] overflow-y-auto pr-1">
                {formData.subjects.map((sub, idx) => (
                  <div key={idx} className="flex gap-2 items-center animate-in fade-in duration-200">
                    <input
                      type="text"
                      required
                      value={sub}
                      onChange={e => {
                        const updated = [...formData.subjects];
                        updated[idx] = e.target.value;
                        setFormData({ ...formData, subjects: updated });
                      }}
                      className="flex-1 px-4 py-2 border border-slate-300 rounded-lg shadow-sm focus:ring-blue-500 focus:border-blue-500 text-sm font-medium"
                      placeholder="e.g. Mathematics, English Language"
                    />

                    {formData.subjects.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeSubjectRow(idx)}
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete Subject"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex justify-between items-center">
          <button
            onClick={() => setStep(Math.max(1, step - 1))}
            className={`px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 ${step === 1 ? 'invisible' : ''}`}
          >
            Back
          </button>
          
          <button
            onClick={handleNext}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors"
          >
            {step === totalSteps ? 'Complete Setup' : 'Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
