import React, { useState, useEffect } from 'react';

export default function App() {
  const [candidates, setCandidates] = useState([]);
  const [activeTab, setActiveTab] = useState('candidates'); // 'candidates' | 'upload' | 'search' | 'match'
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  
  // Semantic Search States
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);

  // Job Matcher States
  const [selectedCandidateId, setSelectedCandidateId] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [matchResult, setMatchResult] = useState(null);
  const [isMatching, setIsMatching] = useState(false);
  const [matchError, setMatchError] = useState(null);

  // Selected Candidate Modal/Detail State
  const [selectedCandidate, setSelectedCandidate] = useState(null);

  const API_BASE = 'http://localhost:8000/api/v1';

  // Fetch candidates on load
  const fetchCandidates = async () => {
    try {
      const res = await fetch(`${API_BASE}/resumes/candidates`);
      if (res.ok) {
        const data = await res.json();
        setCandidates(data);
      }
    } catch (err) {
      console.error("Failed to fetch candidates", err);
    }
  };

  useEffect(() => {
    fetchCandidates();
  }, []);

  // Handle file upload
  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    setUploadError(null);
    setUploadSuccess(false);

    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch(`${API_BASE}/resumes/upload`, {
        method: 'POST',
        body: formData,
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Failed to upload and parse resume.");
      }

      setUploadSuccess(true);
      fetchCandidates(); // Refresh candidate list
      // Reset after a delay
      setTimeout(() => setUploadSuccess(false), 3000);
    } catch (err) {
      setUploadError(err.message);
    } finally {
      setIsUploading(false);
      // Clear file input
      e.target.value = '';
    }
  };

  // Delete candidate
  const handleDeleteCandidate = async (id, e) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this candidate?")) return;

    try {
      const res = await fetch(`${API_BASE}/resumes/candidates/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setCandidates(candidates.filter(c => c.candidate_id !== id));
        if (selectedCandidate?.candidate_id === id) {
          setSelectedCandidate(null);
        }
      }
    } catch (err) {
      console.error("Failed to delete candidate", err);
    }
  };

  // Perform Semantic Search
  const handleSearch = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    try {
      const res = await fetch(`${API_BASE}/search/query`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery, limit: 5 })
      });

      if (res.ok) {
        const data = await res.json();
        setSearchResults(data);
      }
    } catch (err) {
      console.error("Search failed", err);
    } finally {
      setIsSearching(false);
    }
  };

  // Perform JD Match
  const handleMatch = async (e) => {
    e.preventDefault();
    if (!selectedCandidateId || !jobDescription.trim()) return;

    setIsMatching(true);
    setMatchError(null);
    setMatchResult(null);

    try {
      const res = await fetch(`${API_BASE}/search/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidate_id: selectedCandidateId,
          job_description: jobDescription
        })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.detail || "Failed to analyze candidate match.");
      }

      const data = await res.json();
      setMatchResult(data);
    } catch (err) {
      setMatchError(err.message);
    } finally {
      setIsMatching(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Navigation Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 bg-brand-600 rounded-lg flex items-center justify-center font-bold text-lg text-white shadow-lg shadow-brand-500/20">
              R
            </div>
            <div>
              <span className="font-semibold text-lg tracking-tight bg-gradient-to-r from-white to-slate-400 bg-clip-text text-transparent">
                ResumeAI
              </span>
              <span className="text-xs text-brand-500 font-semibold block -mt-1 uppercase tracking-wider">
                Parser & RAG Engine
              </span>
            </div>
          </div>

          <nav className="flex space-x-1">
            {[
              { id: 'candidates', label: 'Candidates' },
              { id: 'upload', label: 'Upload' },
              { id: 'search', label: 'Semantic Search' },
              { id: 'match', label: 'JD Matcher' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setMatchResult(null);
                  setMatchError(null);
                }}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                  activeTab === tab.id
                    ? 'bg-brand-600/15 text-brand-400 border border-brand-500/20'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        
        {/* Candidates List View */}
        {activeTab === 'candidates' && (
          <div>
            <div className="flex justify-between items-center mb-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">Candidates Pool</h1>
                <p className="text-sm text-slate-400">View and manage uploaded resumes processed by local AI.</p>
              </div>
              <button
                onClick={() => setActiveTab('upload')}
                className="bg-brand-600 hover:bg-brand-500 text-white px-4 py-2 rounded-lg text-sm font-semibold flex items-center space-x-2 transition shadow-md shadow-brand-500/10"
              >
                <span>+ Upload Resume</span>
              </button>
            </div>

            {candidates.length === 0 ? (
              <div className="border border-dashed border-slate-800 rounded-2xl p-12 text-center bg-slate-900/20">
                <div className="w-12 h-12 rounded-full bg-slate-850 flex items-center justify-center mx-auto mb-4 text-slate-500">
                  📁
                </div>
                <h3 className="text-lg font-semibold text-slate-300">No resumes uploaded yet</h3>
                <p className="text-slate-500 text-sm mt-1 mb-6">Parse resumes using the local LLM model to start building your pool.</p>
                <button
                  onClick={() => setActiveTab('upload')}
                  className="bg-slate-850 hover:bg-slate-800 text-slate-300 border border-slate-750 px-4 py-2 rounded-lg text-sm font-medium transition"
                >
                  Go to Upload
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {candidates.map((cand) => (
                  <div
                    key={cand.candidate_id}
                    onClick={() => setSelectedCandidate(cand.structured_resume)}
                    className="group border border-slate-850 bg-slate-900/40 rounded-xl p-5 hover:border-brand-500/40 hover:bg-slate-900/70 transition cursor-pointer flex flex-col h-full relative"
                  >
                    {/* Delete button */}
                    <button
                      onClick={(e) => handleDeleteCandidate(cand.candidate_id, e)}
                      className="absolute top-4 right-4 text-slate-500 hover:text-red-400 p-1 rounded-md hover:bg-slate-800 transition opacity-0 group-hover:opacity-100"
                      title="Delete Candidate"
                    >
                      🗑️
                    </button>
                    
                    <div className="mb-4">
                      <div className="w-10 h-10 rounded-full bg-brand-500/10 text-brand-400 flex items-center justify-center font-bold text-base mb-3">
                        {cand.candidate_name.charAt(0)}
                      </div>
                      <h3 className="text-lg font-bold text-white group-hover:text-brand-400 transition">
                        {cand.candidate_name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{cand.candidate_email}</p>
                    </div>

                    <div className="flex-1">
                      <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Key Skills</h4>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-hidden">
                        {(cand.structured_resume.skills || []).slice(0, 6).map((skill, sIdx) => (
                          <span
                            key={sIdx}
                            className="bg-slate-800 text-slate-300 text-xs px-2 py-0.5 rounded border border-slate-700/50"
                          >
                            {skill}
                          </span>
                        ))}
                        {(cand.structured_resume.skills || []).length > 6 && (
                          <span className="text-xs text-slate-500 self-center">
                            +{cand.structured_resume.skills.length - 6} more
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-850 mt-5 pt-3 flex items-center justify-between text-xs text-slate-500">
                      <span className="truncate max-w-[180px]">📄 {cand.file_name}</span>
                      <span className="text-brand-500 font-semibold group-hover:translate-x-1 transition-transform">
                        Details →
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Upload Page */}
        {activeTab === 'upload' && (
          <div className="max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold tracking-tight text-white mb-2">Upload Resume</h1>
            <p className="text-sm text-slate-400 mb-8">
              Upload a candidate's resume (PDF or DOCX). Our local system will automatically parse it, 
              run LLM prompt extraction to extract key sections, and index it into ChromaDB.
            </p>

            <div className="border border-dashed border-slate-800 bg-slate-900/10 rounded-2xl p-10 flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-full bg-slate-850 flex items-center justify-center text-3xl mb-4">
                📤
              </div>
              <p className="text-slate-300 font-medium">Drag & drop resume file here</p>
              <p className="text-slate-500 text-xs mt-1 mb-6">Supports PDF, DOCX up to 10MB</p>

              <label className="bg-brand-600 hover:bg-brand-500 text-white px-5 py-2.5 rounded-lg text-sm font-semibold cursor-pointer transition shadow-md shadow-brand-500/10">
                Browse Files
                <input
                  type="file"
                  accept=".pdf,.docx"
                  onChange={handleFileUpload}
                  disabled={isUploading}
                  className="hidden"
                />
              </label>

              {isUploading && (
                <div className="mt-8 w-full max-w-xs">
                  <div className="flex justify-between items-center mb-1 text-xs">
                    <span className="text-brand-400 font-semibold animate-pulse">Running AI pipeline...</span>
                    <span className="text-slate-500">Parsing & Indexing</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-brand-500 rounded-full w-4/5 animate-infinite-scroll"></div>
                  </div>
                </div>
              )}

              {uploadSuccess && (
                <div className="mt-6 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-4 py-3 rounded-lg text-sm flex items-center space-x-2">
                  <span>✓</span>
                  <span>Resume parsed and indexed successfully!</span>
                </div>
              )}

              {uploadError && (
                <div className="mt-6 bg-red-500/10 border border-red-500/20 text-red-400 px-4 py-3 rounded-lg text-sm max-w-md text-left">
                  <p className="font-semibold">Parsing Error:</p>
                  <p className="text-xs mt-0.5">{uploadError}</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Semantic Search Page */}
        {activeTab === 'search' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-bold tracking-tight text-white mb-2">Semantic Candidate Search</h1>
              <p className="text-sm text-slate-400">
                Type natural language queries to search the resume database (e.g. "React developer who knows AWS"). 
                ChromaDB finds relevant fragments, and we rank candidates by context similarity.
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex gap-3 max-w-3xl mb-8">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="e.g. Docker containerization, Kubernetes, and python automation script..."
                className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-brand-500 transition text-sm"
              />
              <button
                type="submit"
                disabled={isSearching}
                className="bg-brand-600 hover:bg-brand-500 text-white px-6 py-3 rounded-xl text-sm font-semibold transition flex items-center space-x-2"
              >
                {isSearching ? <span>Searching...</span> : <span>Search</span>}
              </button>
            </form>

            {searchResults.length === 0 ? (
              searchQuery && !isSearching ? (
                <div className="text-center py-12 text-slate-500">
                  No matching resume chunks found. Try expanding your search terms.
                </div>
              ) : null
            ) : (
              <div className="space-y-6 max-w-4xl">
                <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">Search Results ({searchResults.length})</h3>
                {searchResults.map((result) => (
                  <div
                    key={result.candidate_id}
                    className="border border-slate-850 bg-slate-900/30 rounded-xl p-6 hover:border-slate-750 transition"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h4 className="text-lg font-bold text-white hover:text-brand-400 transition cursor-pointer" onClick={() => setSelectedCandidate(result.structured_resume)}>
                          {result.candidate_name}
                        </h4>
                        <p className="text-xs text-slate-400 mt-0.5">{result.candidate_email} • {result.file_name}</p>
                      </div>
                      <div className="bg-brand-500/10 text-brand-400 border border-brand-500/20 px-3 py-1 rounded-full text-xs font-bold flex items-center space-x-1">
                        <span>Match Score:</span>
                        <span className="text-white">{result.best_score}%</span>
                      </div>
                    </div>

                    {/* Extracted snippet */}
                    <div className="bg-slate-950/60 rounded-lg p-4 border border-slate-850 mb-4">
                      <span className="text-xs text-slate-500 block mb-1 font-semibold uppercase tracking-wider">Relevant Resume Snippet:</span>
                      <p className="text-sm text-slate-300 italic leading-relaxed">
                        "...{result.matching_chunks[0]?.chunk_text}..."
                      </p>
                    </div>

                    <div className="flex justify-between items-center">
                      <div className="flex gap-1.5 overflow-hidden max-w-xl">
                        {(result.structured_resume.skills || []).slice(0, 5).map((skill, sIdx) => (
                          <span
                            key={sIdx}
                            className="bg-slate-800/40 text-slate-400 text-xs px-2 py-0.5 rounded border border-slate-800"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                      <button
                        onClick={() => {
                          setSelectedCandidateId(result.candidate_id);
                          setActiveTab('match');
                        }}
                        className="text-xs text-brand-400 font-semibold hover:text-brand-300 transition"
                      >
                        Analyze with Job Description →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Job Matcher Page */}
        {activeTab === 'match' && (
          <div>
            <div className="mb-8">
              <h1 className="text-2xl font-bold tracking-tight text-white mb-2">Job Description Matcher</h1>
              <p className="text-sm text-slate-400">
                Match a specific candidate's complete profile against a Job Description. 
                The local LLM evaluates required vs matching skills, outlines gaps, and generates a score.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
              {/* Form Input Panel */}
              <div className="lg:col-span-1 bg-slate-900/30 border border-slate-850 p-6 rounded-xl h-fit">
                <form onSubmit={handleMatch} className="space-y-5">
                  <div>
                    <label className="block text-sm font-semibold text-slate-300 mb-2">
                      1. Select Candidate
                    </label>
                    <select
                      value={selectedCandidateId}
                      onChange={(e) => setSelectedCandidateId(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-brand-500"
                      required
                    >
                      <option value="">-- Choose Candidate --</option>
                      {candidates.map(c => (
                        <option key={c.candidate_id} value={c.candidate_id}>
                          {c.candidate_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-300 mb-2">
                      2. Paste Job Description (JD)
                    </label>
                    <textarea
                      value={jobDescription}
                      onChange={(e) => setJobDescription(e.target.value)}
                      placeholder="Paste the job requirements, responsibilities, and qualifications here..."
                      rows="10"
                      className="w-full bg-slate-900 border border-slate-800 rounded-lg p-3 text-sm text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500"
                      required
                    ></textarea>
                  </div>

                  <button
                    type="submit"
                    disabled={isMatching || !selectedCandidateId || !jobDescription.trim()}
                    className="w-full bg-brand-600 hover:bg-brand-500 disabled:bg-slate-800 disabled:text-slate-500 text-white py-3 rounded-lg text-sm font-semibold transition flex items-center justify-center space-x-2 shadow-lg shadow-brand-500/5"
                  >
                    {isMatching ? <span>Running AI Matcher...</span> : <span>Analyze Fit Match</span>}
                  </button>
                </form>

                {matchError && (
                  <div className="mt-4 bg-red-500/15 border border-red-500/20 text-red-400 p-3 rounded-lg text-xs leading-relaxed">
                    {matchError}
                  </div>
                )}
              </div>

              {/* Analysis Result Panel */}
              <div className="lg:col-span-2 space-y-6">
                {!matchResult && !isMatching && (
                  <div className="border border-slate-850 rounded-xl p-12 text-center text-slate-500 bg-slate-900/10">
                    Select a candidate, paste a job description, and run the analysis to view fit reports.
                  </div>
                )}

                {isMatching && (
                  <div className="border border-slate-850 rounded-xl p-12 text-center bg-slate-900/10 flex flex-col items-center">
                    <div className="w-8 h-8 rounded-full border-2 border-brand-500 border-t-transparent animate-spin mb-4"></div>
                    <p className="text-sm font-medium text-slate-300">Local AI is evaluating candidate qualifications...</p>
                    <p className="text-xs text-slate-500 mt-1">Comparing resume history, matching skills, and analyzing job gaps.</p>
                  </div>
                )}

                {matchResult && (
                  <div className="space-y-6 bg-slate-900/25 border border-slate-850 p-6 rounded-xl">
                    <div className="flex items-center justify-between border-b border-slate-850 pb-5">
                      <div>
                        <h3 className="text-lg font-bold text-white">AI Match Assessment</h3>
                        <p className="text-xs text-slate-400 mt-0.5">Evaluated against the provided requirements</p>
                      </div>
                      <div className="flex items-center space-x-4">
                        <div className="text-right">
                          <span className="text-xs text-slate-400 block">Assessment</span>
                          <span className={`text-sm font-bold ${
                            matchResult.recommendation.includes('Strong') ? 'text-emerald-400' :
                            matchResult.recommendation.includes('Good') ? 'text-brand-400' :
                            matchResult.recommendation.includes('Partial') ? 'text-amber-400' : 'text-rose-400'
                          }`}>
                            {matchResult.recommendation}
                          </span>
                        </div>
                        <div className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center font-bold text-xl ${
                          matchResult.match_score >= 80 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' :
                          matchResult.match_score >= 60 ? 'bg-brand-500/10 text-brand-400 border border-brand-500/20' :
                          matchResult.match_score >= 40 ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20' :
                          'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}>
                          {matchResult.match_score}
                          <span className="text-[9px] -mt-1 uppercase tracking-wider font-semibold opacity-60">Score</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Fit Summary</h4>
                      <p className="text-sm text-slate-300 bg-slate-950/40 border border-slate-850 p-4 rounded-lg leading-relaxed italic">
                        "{matchResult.fit_summary}"
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="bg-slate-950/20 border border-slate-850/80 p-4 rounded-lg">
                        <div className="flex items-center space-x-2 text-emerald-400 mb-3 font-semibold text-sm">
                          <span>✓</span>
                          <span>Matching Skills ({matchResult.matching_skills?.length || 0})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {matchResult.matching_skills?.map((skill, sIdx) => (
                            <span key={sIdx} className="bg-emerald-500/5 text-emerald-300 text-xs px-2.5 py-1 rounded border border-emerald-500/10">
                              {skill}
                            </span>
                          )) || <span className="text-xs text-slate-500">None detected</span>}
                        </div>
                      </div>

                      <div className="bg-slate-950/20 border border-slate-850/80 p-4 rounded-lg">
                        <div className="flex items-center space-x-2 text-rose-400 mb-3 font-semibold text-sm">
                          <span>✗</span>
                          <span>Missing Skills / Gaps ({matchResult.missing_skills?.length || 0})</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {matchResult.missing_skills?.map((skill, sIdx) => (
                            <span key={sIdx} className="bg-rose-500/5 text-rose-300 text-xs px-2.5 py-1 rounded border border-rose-500/10">
                              {skill}
                            </span>
                          )) || <span className="text-xs text-slate-500">No major gaps found</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Candidate Structured Profile Modal / Sidebar Detail View */}
      {selectedCandidate && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex justify-end">
          <div className="w-full max-w-2xl bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl p-6 overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
              <div>
                <h2 className="text-xl font-bold text-white">{selectedCandidate.name}</h2>
                <p className="text-sm text-slate-400">{selectedCandidate.email} • {selectedCandidate.phone || 'No phone'}</p>
              </div>
              <button
                onClick={() => setSelectedCandidate(null)}
                className="text-slate-400 hover:text-white px-3 py-1.5 rounded-lg hover:bg-slate-800 transition text-sm font-semibold"
              >
                Close ×
              </button>
            </div>

            <div className="space-y-6">
              {/* Skills */}
              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-widest mb-3">Professional Skills</h3>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCandidate.skills?.map((skill, sIdx) => (
                    <span
                      key={sIdx}
                      className="bg-slate-800 text-slate-300 text-xs px-2.5 py-1 rounded-md border border-slate-700/50"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              {/* Work Experience */}
              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-widest mb-4">Work Experience</h3>
                {selectedCandidate.experience?.length === 0 ? (
                  <p className="text-sm text-slate-500">No work experience listed.</p>
                ) : (
                  <div className="space-y-4 border-l border-slate-800 pl-4">
                    {selectedCandidate.experience?.map((exp, eIdx) => (
                      <div key={eIdx} className="relative">
                        <div className="absolute w-2.5 h-2.5 bg-brand-500 rounded-full -left-[21.5px] top-1.5 border-2 border-slate-900"></div>
                        <div className="flex justify-between items-start">
                          <h4 className="text-sm font-bold text-white">{exp.role}</h4>
                          <span className="text-xs text-slate-500">{exp.start_date} - {exp.end_date}</span>
                        </div>
                        <p className="text-xs text-brand-500 font-semibold mb-1.5">{exp.company}</p>
                        <p className="text-xs text-slate-400 leading-relaxed">{exp.description}</p>
                        {exp.technologies?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {exp.technologies.map((tech, tIdx) => (
                              <span key={tIdx} className="text-[10px] bg-slate-950 text-slate-400 px-1.5 py-0.5 rounded">
                                {tech}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Projects */}
              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-widest mb-4">Projects</h3>
                {selectedCandidate.projects?.length === 0 ? (
                  <p className="text-sm text-slate-500">No projects listed.</p>
                ) : (
                  <div className="space-y-4">
                    {selectedCandidate.projects?.map((proj, pIdx) => (
                      <div key={pIdx} className="bg-slate-950/40 border border-slate-850 p-4 rounded-lg">
                        <h4 className="text-sm font-bold text-white mb-1">{proj.title}</h4>
                        <p className="text-xs text-slate-400 leading-relaxed mb-2">{proj.description}</p>
                        {proj.technologies?.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {proj.technologies.map((tech, tIdx) => (
                              <span key={tIdx} className="text-[10px] bg-slate-900 text-slate-400 px-1.5 py-0.5 rounded border border-slate-800">
                                {tech}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Education */}
              <div>
                <h3 className="text-xs font-bold text-brand-400 uppercase tracking-widest mb-3">Education</h3>
                {selectedCandidate.education?.length === 0 ? (
                  <p className="text-sm text-slate-500">No education history listed.</p>
                ) : (
                  <div className="space-y-3">
                    {selectedCandidate.education?.map((edu, edIdx) => (
                      <div key={edIdx} className="flex justify-between items-start text-xs border-b border-slate-850 pb-2">
                        <div>
                          <h4 className="font-bold text-white">{edu.school}</h4>
                          <p className="text-slate-400">{edu.degree} in {edu.field_of_study}</p>
                        </div>
                        <span className="text-slate-500">{edu.graduation_year}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-slate-900 bg-slate-950 py-6 text-center text-xs text-slate-600">
        AI Resume Parser © 2026. Powered by local Ollama ({settings.OLLAMA_MODEL}) & ChromaDB RAG.
      </footer>
    </div>
  );
}
