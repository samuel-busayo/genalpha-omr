import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ImportExportModal } from "@/features/academic/ImportExportModal";

// Mock Data
const initialClasses = [
  { id: "1", name: "JSS 1", arms: ["Gold", "Silver", "Diamond"], status: "active", subjects_count: 12 },
  { id: "2", name: "JSS 2", arms: ["Gold", "Silver"], status: "active", subjects_count: 14 },
  { id: "3", name: "JSS 3", arms: [], status: "active", subjects_count: 10 },
];

export function ClassesPage() {
  const [classes] = useState(initialClasses);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);

  const filtered = classes.filter(c => c.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Classes</h2>
            <p className="text-sm text-slate-500 mt-1">Manage school classes and optional arms/streams.</p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowModal(true)}
              className="px-4 py-2 border border-slate-300 text-slate-700 bg-white rounded-lg text-sm font-medium hover:bg-slate-50 shadow-sm transition-colors"
            >
              Import CSV
            </button>
            <button className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors">
              + Create Class
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200">
            <input
              type="text"
              placeholder="Search classes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:max-w-xs px-4 py-2 border border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Class Name</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Arms/Streams</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Subjects</th>
                  <th scope="col" className="relative px-6 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filtered.map((cls) => (
                  <tr key={cls.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">{cls.name}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {cls.arms.length > 0 ? cls.arms.map(arm => (
                          <span key={arm} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-50 text-blue-700 border border-blue-100">
                            {arm}
                          </span>
                        )) : <span className="text-slate-400 text-sm italic">None</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-slate-600 font-medium">{cls.subjects_count}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <button className="text-blue-600 hover:text-blue-900 mr-4 font-semibold">
                        Assign Subjects
                      </button>
                      <button className="text-slate-400 hover:text-slate-600">
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          
          {filtered.length === 0 && (
            <div className="p-12 text-center">
              <div className="text-4xl mb-4">🏫</div>
              <h3 className="text-lg font-medium text-slate-900">No classes found</h3>
              <p className="mt-1 text-sm text-slate-500">You haven't created any classes yet.</p>
            </div>
          )}
        </div>
      </div>
      <ImportExportModal 
        isOpen={showModal} 
        onClose={() => setShowModal(false)} 
        entityName="Classes" 
      />
    </DashboardLayout>
  );
}
