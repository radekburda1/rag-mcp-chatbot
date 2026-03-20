"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Upload, FileText, Bot, User, CheckCircle2, Loader2, File, X, RotateCcw } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

type Message = { id: string; role: "user" | "assistant" | "system"; content: string };

type UploadedFile = { name: string; filePath: string };

export default function ChatUI() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFile[]>([]);
  const [notifiedFiles, setNotifiedFiles] = useState<Set<string>>(new Set());
  const [isUploading, setIsUploading] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<"idle" | "success" | "error">("idle");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (selectedFile.type !== "application/pdf" && selectedFile.type !== "text/plain") {
      alert("Please upload a PDF or TXT file.");
      return;
    }

    setIsUploading(true);
    setUploadStatus("idle");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });

      if (response.ok) {
        const data = await response.json();
        setUploadStatus("success");
        setUploadedFiles(prev => [...prev, { name: selectedFile.name, filePath: data.filePath }]);
      } else {
        setUploadStatus("error");
      }
    } catch (error) {
      console.error("Upload failed", error);
      setUploadStatus("error");
    } finally {
      setIsUploading(false);
    }
  };


  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value);

  const removeFile = (filePathToRemove: string) => {
    setUploadedFiles(prev => prev.filter(f => f.filePath !== filePathToRemove));
    setNotifiedFiles(prev => {
      const next = new Set(prev);
      next.delete(filePathToRemove);
      return next;
    });
  };

  const handleReset = async () => {
    if (!confirm("Are you sure you want to reset the entire context? This will clear all messages and the vector store.")) return;
    
    setIsLoading(true);
    try {
      await fetch("/api/reset", { method: "POST" });
      setMessages([]);
      setUploadedFiles([]);
      setNotifiedFiles(new Set());
    } catch (error) {
      console.error("Reset failed", error);
      alert("Failed to reset context.");
    } finally {
      setIsLoading(false);
      window.location.reload();
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || uploadedFiles.length === 0 || isLoading) return;

    let systemNote = "";
    const newFiles = uploadedFiles.filter(f => !notifiedFiles.has(f.filePath));
    if (newFiles.length > 0) {
      systemNote = `[System Note: The user has uploaded the following document(s):\n${newFiles.map(f => `- ${f.filePath}`).join("\n")}\nPlease use the load_document tool on EACH path now.]\n\n`;
      setNotifiedFiles(prev => new Set([...prev, ...newFiles.map(f => f.filePath)]));
    }

    const userInput = input;
    const userMessage: Message = { id: Date.now().toString(), role: "user", content: systemNote + userInput };
    
    setMessages(prev => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // send all previous messages + new user message
        body: JSON.stringify({ messages: [...messages, userMessage] }),
      });

      if (!response.ok) throw new Error("Failed to get response");
      
      const data = await response.text();
      const aiMessage: Message = { id: (Date.now() + 1).toString(), role: "assistant", content: data };
      setMessages(prev => [...prev, aiMessage]);
      
    } catch (error) {
       console.error(error);
       setMessages(prev => [...prev, { id: Date.now().toString(), role: "assistant", content: "Error connecting to AI." }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] max-w-4xl mx-auto w-full bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
      
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg">
            <Bot size={24} />
          </div>
          <div>
            <h1 className="font-semibold text-slate-800 dark:text-slate-200">Local Document Explorer</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">Powered by MCP, NextJS & Ollama</p>
          </div>
        </div>

        {/* Actions Area */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleReset}
            disabled={isLoading}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800/30 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors disabled:opacity-50"
            title="Clear all messages and vector store"
          >
            <RotateCcw size={16} />
            <span className="hidden md:inline">Reset Context</span>
          </button>

          <div className="relative">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".pdf,.txt"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors disabled:opacity-50"
            >
              {isUploading ? (
                <Loader2 size={16} className="animate-spin text-blue-500" />
              ) : uploadStatus === "success" ? (
                <CheckCircle2 size={16} className="text-emerald-500" />
              ) : (
                <Upload size={16} />
              )}
              <span className="hidden sm:inline">
                {isUploading ? "Uploading..." : uploadedFiles.length > 0 ? `${uploadedFiles.length} file(s) ready` : "Upload Document"}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50 dark:bg-slate-900">
        <AnimatePresence>
          {messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col items-center justify-center h-full text-center space-y-4"
            >
              <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-full">
                <FileText size={48} className="text-slate-400 dark:text-slate-500" />
              </div>
              <div>
                <h3 className="text-lg font-medium text-slate-700 dark:text-slate-300">Ready to explore</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400 max-w-sm mt-1">
                  Upload a PDF or TXT file above, then ask questions about its content.
                </p>
              </div>
            </motion.div>
          ) : (
            messages.map((message) => (
              <motion.div
                key={message.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex gap-4 ${
                  message.role === "user" ? "flex-row-reverse" : "flex-row"
                }`}
              >
                <div
                  className={`flex items-center justify-center w-8 h-8 rounded-full shrink-0 ${
                    message.role === "user"
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {message.role === "user" ? <User size={16} /> : <Bot size={16} />}
                </div>
                <div
                  className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                    message.role === "user"
                      ? "bg-blue-600 text-white rounded-tr-none"
                      : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-tl-none shadow-sm"
                  }`}
                >
                  <p className="whitespace-pre-wrap leading-relaxed text-[15px]">
                    {/* Only show the actual user prefix if there is a system Note injected so the user doesn't see it directly. This removes the System Note from display. */}
                    {message.role === 'user' ? message.content.replace(/\[System Note:[\s\S]*?\]\n\n/, '') : message.content}
                  </p>
                </div>
              </motion.div>
            ))
          )}
        </AnimatePresence>
        
        {isLoading && messages[messages.length - 1]?.role === 'user' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex gap-4"
          >
             <div className="flex items-center justify-center w-8 h-8 rounded-full shrink-0 bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                <Bot size={16} />
              </div>
              <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                <div className="w-2 h-2 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: "300ms" }} />
              </div>
          </motion.div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
        
        {/* Uploaded Files Chips */}
        {uploadedFiles.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3 max-w-3xl mx-auto px-1">
            {uploadedFiles.map(f => (
              <div key={f.filePath} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-full text-xs font-medium border border-blue-200 dark:border-blue-800/30">
                <File size={14} className="opacity-70" />
                <span className="truncate max-w-[200px]" title={f.name}>{f.name}</span>
                <button 
                  onClick={() => removeFile(f.filePath)} 
                  className="p-0.5 hover:bg-blue-200 dark:hover:bg-blue-800/50 rounded-full text-blue-500 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-200 transition-colors"
                  type="button"
                  title="Remove from context"
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={onSubmit}
          className="relative flex items-center max-w-3xl mx-auto"
        >
          <input
            type="text"
            value={input || ""}
            onChange={handleInputChange}
            placeholder="Ask a question about your document..."
            className="w-full px-4 py-3 pr-12 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-shadow text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
            disabled={isLoading || uploadedFiles.length === 0}
          />
          <button
            type="submit"
            disabled={isLoading || !(input || "").trim() || uploadedFiles.length === 0}
            className="absolute right-2 p-2 text-white bg-blue-600 rounded-full hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors"
          >
            <Send size={16} className="ml-[1px]" />
          </button>
        </form>
        {!uploadedFiles.length && (
          <p className="text-center text-xs text-orange-500 mt-2">
            Please upload a document to enable chat.
          </p>
        )}
      </div>
    </div>
  );
}
