import React from 'react'

// BUILD_TIME is set when the module is (re)loaded. HMR will replace the module and
// update this value — useful to confirm hot-reload is working.
const BUILD_TIME = new Date().toLocaleTimeString();

function Home() {
  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center">
      <div className="text-center">
        <h1 className="text-4xl font-bold text-gray-800 mb-4">BudgetBuddy</h1>
        <p className="text-sm text-gray-600 mb-2">Build time: {BUILD_TIME}</p>
        <p className="text-lg text-gray-600 mb-8">Track Smart. Save Smart.</p>
        <div className="space-x-4">
          <a href="/login" className="bg-blue-500 text-white px-6 py-2 rounded">Login</a>
          <a href="/signup" className="bg-green-500 text-white px-6 py-2 rounded">Signup</a>
        </div>
      </div>
    </div>
  );
}

export default Home;