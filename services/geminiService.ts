import { GoogleGenAI } from "@google/genai";
import { AnalysisResult } from '../types';
import { MASTER_SYSTEM_PROMPT, GEMINI_MODEL } from '../constants';

// Helper to encode file to Base64
const fileToGenerativePart = async (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Remove data url prefix (e.g. "data:video/mp4;base64,")
      const base64Content = base64String.split(',')[1];
      resolve(base64Content);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const analyzeVideo = async (file: File, apiKey: string): Promise<AnalysisResult> => {
  if (!apiKey) {
    throw new Error("API Key is missing.");
  }

  const ai = new GoogleGenAI({ apiKey });
  
  // Note: For very large videos in production, we would use the File API (upload).
  // For this 'fully functional' React app without a backend, we use inline data (Base64).
  // This limits file size to approx 20MB-50MB depending on browser/API limits.
  // Ideally, we would use the Files API if the SDK supported it purely client-side securely, 
  // but inline is the most robust "no-setup" method for this prompt.
  
  const base64Video = await fileToGenerativePart(file);

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: file.type,
                data: base64Video
              }
            },
            {
              text: "Perform full surveillance analysis."
            }
          ]
        }
      ],
      config: {
        systemInstruction: MASTER_SYSTEM_PROMPT,
        responseMimeType: "application/json",
        // Higher token limit for detailed reports
        maxOutputTokens: 8192, 
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");

    // Clean potential markdown blocks just in case
    const jsonString = text.replace(/```json/g, '').replace(/```/g, '').trim();
    const data = JSON.parse(jsonString);

    return {
      summary: data.summary || "No summary provided.",
      subjects: data.subjects || [],
      timeline: data.timeline || [],
      anomalies: data.anomalies || [],
      rawOutput: JSON.stringify(data, null, 2)
    };

  } catch (error) {
    console.error("Gemini Analysis Error:", error);
    throw error;
  }
};