import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { ImportExportModal } from "@/features/academic/ImportExportModal";

// Mock Data
const initialSubjects = [
  { id: "1", name: "Mathematics", code: "MTH", status: "active", classes_assigned: 3 },
  { id: "2", name: "English Language", code: "ENG", status: "active", classes_assigned: 3 },
  { id: "3", name: "Basic Science", code: "BSC", status: "active", classes_assigned: 1 },
];

export function SubjectsPage() {
  const [subjects] = useState(initialSubjects);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);

  const filtered = subjects.filter(s => 
    s.name.toLowerCase().includes(search.toLowerCase()) || 
    (s.code && s.code.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center flex-wrap gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Subjects</h2>
            <p className="text-sm text-slate-500 mt-1">Manage the master list of subjects for your school.</p>
          </div>
          <div className="flex items-center gap-3">
            <button 
              onClick={() => setShowModal(true)}
              className="px-4 py-2 border border-slate-300 text-slate-700 bg-white rounded-lg text-sm font-medium hover:bg-slate-50 shadow-sm transition-colors"
            >
              Import CSV
            </button>
            <button className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors">
              + Create Subject
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-4 border-b border-slate-200">
            <input
              type="text"
              placeholder="Search subjects by name or code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full sm:max-w-md px-4 py-2 border border-slate-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-sm"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Subject Name</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Code</th>
                  <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Classes Assigned</th>
                  <th scope="col" className="relative px-6 py-3"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {filtered.map((subject) => (
                  <tr key={subject.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">{subject.name}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {subject.code ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-mono font-medium bg-slate-100 text-slate-700">
                          {subject.code}
                        </span>
                      ) : (
                        <span className="text-sm text-slate-400 italic">None</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="text-sm text-slate-600 font-medium">{subject.classes_assigned}</span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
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
              <div className="text-4xl mb-4">📚</div>
              <h3 className="text-lg font-medium text-slate-900">No subjects found</h3>
              <p className="mt-1 text-sm text-slate-500">You haven't added any subjects yet.</p>
            </div>
          )}
        </div>
      </div>
      <ImportExportModal 
        isOpen={showModal} 
        onClose={() => setShowModal(false)} 
        entityName="Subjects" 
      />
    </DashboardLayout>
  );
}
