import React, { useState, useRef } from "react";
import axios from "axios";
import './App.css';

function App() {
  const [text, setText] = useState("");
  const [summary, setSummary] = useState("");
  const [file, setFile] = useState(null);
  const [fileName, setFileName] = useState("");
  const [mode, setMode] = useState("text");
  const [loading, setLoading] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [youtubeURL, setYoutubeURL] = useState("");
  const fileInputRef = useRef(null);
  const summaryRef = useRef(null);

  const handlesummarize = async () => {
    setLoading(true);
    setSummary("");
    try {
      let response = null;
      const baseURL = 'http://localhost:5000';
      const axiosConfig = {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000 // 30 seconds timeout
      };

      if (mode === "text") {
        if (!text.trim()) {
          alert("Please enter text to summarize.");
          setLoading(false);
          return;
        }
        console.log("Sending text to summarize:", text.substring(0, 100) + (text.length > 100 ? '...' : ''));
        response = await axios.post(
          `${baseURL}/summarize/text`, 
          { text },
          axiosConfig
        );
      } else if (mode === "pdf") {
        if (!file) {
          alert("Please select a PDF file.");
          setLoading(false);
          return;
        }
        const formData = new FormData();
        formData.append("file", file);
        response = await axios.post(
          `${baseURL}/summarize/pdf`, 
          formData, 
          { 
            headers: { 
              'Content-Type': 'multipart/form-data',
              'Accept': 'application/json'
            },
            timeout: 60000 // 60 seconds for file uploads
          }
        );

      }

      if (response && response.data) {
        console.log("Received response:", response.data);
        setSummary(response.data.summary || response.data);
      } else {
        throw new Error("Empty response from server");
      }
    } catch (err) {
      console.error("Error details:", {
        message: err.message,
        response: err.response?.data,
        status: err.response?.status,
        config: {
          url: err.config?.url,
          method: err.config?.method,
          data: err.config?.data
        }
      });
      
      let errorMessage = "Error summarizing content.\n\n";
      
      if (err.response) {
        // Server responded with an error status code
        errorMessage += `Server Error (${err.response.status}): ${err.response.statusText}\n`;
        if (err.response.data) {
          if (typeof err.response.data === 'object') {
            errorMessage += JSON.stringify(err.response.data, null, 2);
          } else {
            errorMessage += err.response.data;
          }
        }
      } else if (err.request) {
        // The request was made but no response was received
        errorMessage += "No response from server. Please check:\n";
        errorMessage += "1. Is your backend server running?\n";
        errorMessage += `2. Is it accessible at ${err.config?.url || 'the endpoint'}?\n`;
        errorMessage += "3. Check the server logs for any errors.\n";
      } else {
        // Something happened in setting up the request
        errorMessage += `Request setup error: ${err.message}`;
      }
      
      alert(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      setFileName(selectedFile.name);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile && droppedFile.type === 'application/pdf') {
      setFile(droppedFile);
      setFileName(droppedFile.name);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const copyToClipboard = () => {
    if (summary) {
      navigator.clipboard.writeText(summary);
      // You can add a toast notification here
      alert('Summary copied to clipboard!');
    }
  };

  const clearAll = () => {
    setText('');
    setSummary('');
    setFile(null);
    setFileName('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>AI Summarizer</h1>
        <p className="subtitle">Transform your content into concise summaries</p>
      </header>

      <div className="mode-selector">
        <button
          className={`mode-btn ${mode === "text" ? "active" : ""}`}
          onClick={() => setMode("text")}
        >
          <i className="fas fa-align-left"></i> Text
        </button>
        <button
          className={`mode-btn ${mode === "pdf" ? "active" : ""}`}
          onClick={() => setMode("pdf")}
        >
          <i className="fas fa-file-pdf"></i> PDF
        </button>
      </div>

      <div className="input-container">
        {mode === "text" && (
          <div className="text-input-wrapper">
            <div className="input-header">
              <h3>Enter your text</h3>
              <button 
                className="clear-btn"
                onClick={() => setText('')}
                disabled={!text}
              >
                <i className="fas fa-trash-alt"></i> Clear
              </button>
            </div>
            <textarea
              className="text-input"
              placeholder="Paste your text here..."
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={10}
            ></textarea>
            <div className="char-count">{text.length} characters</div>
          </div>
        )}

        {mode === "pdf" && (
          <div 
            className="file-upload-area"
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept="application/pdf"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            {!fileName ? (
              <>
                <i className="fas fa-cloud-upload-alt"></i>
                <p>Drag & drop a PDF file here or click to browse</p>
                <p className="file-types">Supported format: .pdf</p>
              </>
            ) : (
              <div className="file-selected">
                <i className="fas fa-file-pdf"></i>
                <p>{fileName}</p>
                <button 
                  className="change-file-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                    setFileName('');
                  }}
                >
                  Change File
                </button>
              </div>
            )}
          </div>
        )}

      </div>

      <div className="action-buttons">
        <button 
          className="summarize-btn" 
          onClick={handlesummarize} 
          disabled={loading || (mode === 'text' && !text.trim()) || 
                   (mode === 'pdf' && !file)}
        >
          {loading ? (
            <>
              <i className="fas fa-spinner fa-spin"></i> Processing...
            </>
          ) : (
            <>
              <i className="fas fa-magic"></i> Generate Summary
            </>
          )}
        </button>
        
        <button 
          className="clear-all-btn"
          onClick={clearAll}
          disabled={!text && !file && !youtubeURL && !summary}
        >
          <i className="fas fa-broom"></i> Clear All
        </button>
      </div>

      {summary && (
        <div className="summary-container" ref={summaryRef}>
          <div className="summary-header">
            <h2>
              <i className="fas fa-file-alt"></i> Summary
            </h2>
            <div className="summary-actions">
              <button 
                className="copy-btn" 
                onClick={copyToClipboard}
                title="Copy to clipboard"
              >
                <i className="far fa-copy"></i>
              </button>
              <button 
                className={`expand-btn ${isExpanded ? 'expanded' : ''}`}
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Collapse' : 'Expand'}
              >
                {isExpanded ? (
                  <i className="fas fa-compress-alt"></i>
                ) : (
                  <i className="fas fa-expand-alt"></i>
                )}
              </button>
            </div>
          </div>
          <div className={`summary-content ${isExpanded ? 'expanded' : ''}`}>
            {summary}
          </div>
          <div className="summary-footer">
            <span>{summary.split(/\s+/).length} words</span>
            <span>{summary.length} characters</span>
          </div>
        </div>
      )}

      <footer className="app-footer">
        <p>© {new Date().getFullYear()} AI Summarizer | Built by John Kiguma</p>
      </footer>
    </div>
  );
}

export default App;