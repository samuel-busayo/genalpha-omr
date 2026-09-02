import { useState } from "react";

interface ImportExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  entityName: string; // e.g. "Classes", "Subjects", "Assignments"
}

export function ImportExportModal({ isOpen, onClose, entityName }: ImportExportModalProps) {
  const [activeTab, setActiveTab] = useState<"import" | "export">("import");
  const [file, setFile] = useState<File | null>(null);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />

      {/* Modal */}
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md relative z-10 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex justify-between items-center">
          <h3 className="text-lg font-bold text-slate-900">Manage {entityName}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <span className="text-xl">×</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-slate-200">
          <button
            onClick={() => setActiveTab("import")}
            className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "import" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Import CSV
          </button>
          <button
            onClick={() => setActiveTab("export")}
            className={`flex-1 py-3 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "export" ? "border-blue-600 text-blue-600" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            Export CSV
          </button>
        </div>

        {/* Content */}
        <div className="p-6 flex-1 bg-slate-50">
          {activeTab === "import" ? (
            <div className="space-y-4 animate-in fade-in">
              <div className="bg-blue-50 border border-blue-100 p-4 rounded-lg">
                <h4 className="text-sm font-medium text-blue-900 mb-1">Download Template</h4>
                <p className="text-xs text-blue-700 mb-3">Ensure your CSV matches the required format before uploading.</p>
                <button className="text-xs font-medium bg-white border border-blue-200 text-blue-700 px-3 py-1.5 rounded shadow-sm hover:bg-blue-50">
                  Download {entityName} Template
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Upload CSV File</label>
                <div className="mt-1 flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-lg bg-white hover:bg-slate-50 transition-colors cursor-pointer">
                  <div className="space-y-1 text-center">
                    <div className="text-4xl text-slate-400 mb-2">📄</div>
                    <div className="flex text-sm text-slate-600 justify-center">
                      <label htmlFor="file-upload" className="relative cursor-pointer bg-white rounded-md font-medium text-blue-600 hover:text-blue-500">
                        <span>Upload a file</span>
                        <input 
                          id="file-upload" 
                          name="file-upload" 
                          type="file" 
                          className="sr-only" 
                          accept=".csv"
                          onChange={(e) => setFile(e.target.files?.[0] || null)}
                        />
                      </label>
                      <p className="pl-1">or drag and drop</p>
                    </div>
                    <p className="text-xs text-slate-500">CSV up to 10MB</p>
                    {file && <p className="text-sm font-medium text-green-600 mt-2">Selected: {file.name}</p>}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 animate-in fade-in text-center py-6">
              <div className="text-4xl mb-4">⬇️</div>
              <h4 className="text-sm font-medium text-slate-900">Download {entityName} Data</h4>
              <p className="text-xs text-slate-500 mb-4">Export all active and archived records to a CSV file.</p>
              <button className="w-full py-2 px-4 bg-slate-900 text-white text-sm font-medium rounded-lg shadow-sm hover:bg-slate-800 transition-colors">
                Export to CSV
              </button>
            </div>
          )}
        </div>

        {/* Footer actions for import only */}
        {activeTab === "import" && (
          <div className="px-6 py-4 bg-white border-t border-slate-200 flex justify-end gap-3">
            <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg shadow-sm hover:bg-slate-50">
              Cancel
            </button>
            <button 
              disabled={!file}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-lg shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              Start Import
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
