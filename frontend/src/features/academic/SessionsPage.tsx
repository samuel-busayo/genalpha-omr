import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";

// Mock Data
const initialSessions = [
  { id: "1", name: "2025/2026", status: "archived", is_active: false, start_date: "2025-09-01", end_date: "2026-07-31" },
  { id: "2", name: "2026/2027", status: "active", is_active: true, start_date: "2026-09-01", end_date: "2027-07-31" },
];

export function SessionsPage() {
  const [sessions] = useState(initialSessions);
  const [_showCreateModal, setShowCreateModal] = useState(false);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Academic Sessions</h2>
            <p className="text-sm text-slate-500 mt-1">Manage school years and activate the current session.</p>
          </div>
          <button 
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 shadow-sm transition-colors"
          >
            + Create Session
          </button>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Session Name</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Timeline</th>
                <th scope="col" className="relative px-6 py-3"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {sessions.map((session) => (
                <tr key={session.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-slate-900">{session.name}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                      session.is_active 
                        ? 'bg-green-100 text-green-800 border border-green-200' 
                        : session.status === 'archived' 
                          ? 'bg-slate-100 text-slate-800 border border-slate-200'
                          : 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                    }`}>
                      {session.status.toUpperCase()}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                    {session.start_date} to {session.end_date}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    {!session.is_active && session.status !== 'archived' && (
                      <button className="text-blue-600 hover:text-blue-900 mr-4 font-semibold">
                        Set Active
                      </button>
                    )}
                    <button className="text-slate-400 hover:text-slate-600">
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          
          {sessions.length === 0 && (
            <div className="p-12 text-center">
              <div className="text-4xl mb-4">📅</div>
              <h3 className="text-lg font-medium text-slate-900">No sessions found</h3>
              <p className="mt-1 text-sm text-slate-500">Get started by creating your first academic session.</p>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
