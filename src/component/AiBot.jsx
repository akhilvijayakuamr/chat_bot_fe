import React, { useState, useRef } from "react";
import axios from "axios";
import { Button, Typography, Card, CardContent, Box, CircularProgress, Container, Grid } from "@mui/material";
import MicIcon from '@mui/icons-material/Mic';
import MicOffIcon from '@mui/icons-material/MicOff';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;
const API_KEY = import.meta.env.VITE_ELEVEN_LABS_API_KEY;
const ELEVEN_LABS_VOICE_ID = import.meta.env.VITE_ELEVEN_LABS_VOICE_ID;

export default function AiBot() {
  const [recording, setRecording] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [aiResponse, setAiResponse] = useState("");
  const [userText, setUserText] = useState(""); 
  const [responseReady, setResponseReady] = useState(false);
  const [isPressing, setIsPressing] = useState(false);
  const pressTimerRef = useRef(null);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const audioRef = useRef(null); // Ref for audio playback

  const startRecording = async () => {
    // Pause the audio if it's playing
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null; // Clear the audio reference
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorderRef.current = new MediaRecorder(stream);
    audioChunksRef.current = [];

    mediaRecorderRef.current.ondataavailable = (event) => {
      audioChunksRef.current.push(event.data);
    };

    mediaRecorderRef.current.onstop = () => {
      const audioBlob = new Blob(audioChunksRef.current, { type: "audio/wav" });
      sendAudioToBackend(audioBlob);
    };

    mediaRecorderRef.current.start();
    setRecording(true);
  };

  const stopRecording = () => {
    mediaRecorderRef.current.stop();
    setRecording(false);
  };

  const sendAudioToBackend = async (audioBlob) => {
    setLoadingAudio(true);
    const formData = new FormData();
    formData.append("file", audioBlob, "recording.wav");

    try {
      setLoadingAudio(true); // Set loading state to true while waiting for the backend response
      const response = await axios.post(`${BACKEND_URL}/ai-process`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const { response: aiResponseText, user_input: userInputText } = response.data; // Destructure response data
      console.log("Backend Response:", response.data);
      setAiResponse(aiResponseText); // Set the AI response from the backend
      setUserText(userInputText); // Set the user input from the backend
      callElevenLabsTTS(aiResponseText); // Call TTS to convert the AI response to speech
    } catch (error) {
      console.error("Error uploading audio:", error);
      setLoadingAudio(false); // Stop loading state in case of error
    }
  };

  // Touch event handlers for mobile devices
  const handleTouchStart = (e) => {
    e.preventDefault();
    setIsPressing(true);
    
    // Start a timer to begin recording after a short delay
    pressTimerRef.current = setTimeout(() => {
      startRecording();
    }, 300); // 300ms delay before starting recording
  };

  const handleTouchEnd = (e) => {
    e.preventDefault();
    setIsPressing(false);
    
    // Clear the press timer if it exists
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    
    // Only stop recording if we were actually recording
    if (recording) {
      stopRecording();
    }
  };

  const handleTouchCancel = (e) => {
    e.preventDefault();
    setIsPressing(false);
    
    // Clear the press timer if it exists
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    
    // Only stop recording if we were actually recording
    if (recording) {
      stopRecording();
    }
  };

  const callElevenLabsTTS = async (text) => {
    setLoadingAudio(true); // Set loading state while awaiting Eleven Labs response
    setResponseReady(false); // Response is not ready until Eleven Labs finishes TTS conversion

    // Stop any ongoing audio playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const ttsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_LABS_VOICE_ID}`;
    const ssmlText = `<speak>
                        <prosody rate="5%">
                          ${text.replace(/([.,!?;:])/g, "$1<break time='200ms'/>")}
                        </prosody>
                      </speak>`;
    // Wrap text in SSML for TTS

    try {
      const response = await fetch(ttsUrl, {
        method: "POST",
        headers: {
          "xi-api-key": API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: ssmlText,
          voice_settings: { stability: 0.5, similarity_boost: 0.5 },
        }),
      });

      if (!response.ok) {
        throw new Error(`TTS API error: ${response.statusText}`);
      }

      const audioBlob = await response.blob(); // Get audio blob from TTS API
      const audioUrl = URL.createObjectURL(audioBlob); // Create a URL for the audio

      const audio = new Audio(audioUrl); // Create a new audio object

      // Stop any existing audio playback
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      // Play the audio once it's ready
      audio.onloadeddata = () => {
        setLoadingAudio(false); // Stop loading state once the audio is loaded
        setResponseReady(true); // Set response as ready
        audio.play(); // Start playing the audio
      };

      // Store reference to the current audio
      audioRef.current = audio;
    } catch (error) {
      console.error("Error in ElevenLabs TTS:", error); // Handle any errors from the TTS API
      setLoadingAudio(false); // Stop the loading spinner
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #2E7D32 0%, #FFD700 100%)",
        py: { xs: 2, sm: 4 },
      }}
    >
      <Container maxWidth="sm">
        <Card
          sx={{
            borderRadius: 3,
            boxShadow: 3,
            p: { xs: 2, sm: 3 },
            backgroundColor: "#fdfdfd",
          }}
        >
          <CardContent>
            <Grid container spacing={2} direction="column">
              <Grid item xs={12}>
                <Typography
                  variant="h4"
                  align="center"
                  gutterBottom
                  sx={{ color: "#2E7D32", fontWeight: "bold", fontSize: { xs: "1.8rem", sm: "2.2rem" } }}
                >
                  <AttachMoneyIcon sx={{ mr: 1, fontSize: { xs: "2rem", sm: "2.5rem" } }} />
                  Get Good With Money
                </Typography>
              </Grid>
              <Grid item xs={12} container justifyContent="center">
                <Button
                  variant="contained"
                  color="success"
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  onTouchCancel={handleTouchCancel}
                  onMouseDown={startRecording}
                  onMouseUp={stopRecording}
                  startIcon={recording ? <MicIcon /> : <MicOffIcon />}
                  sx={{
                    py: 1.5,
                    px: 3,
                    mb: 2,
                    fontSize: { xs: "0.9rem", sm: "1rem" },
                    touchAction: "none",
                    transform: isPressing ? 'scale(0.95)' : 'scale(1)',
                    transition: 'transform 0.1s ease',
                    backgroundColor: isPressing ? '#1b5e20' : undefined,
                  }}
                >
                  {recording ? "Recording..." : isPressing ? "Hold to Speak" : "Hold to Speak"}
                </Button>
              </Grid>
              <Grid item xs={12}>
                {loadingAudio && (
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100px" }}>
                    <CircularProgress size={36} color="success" sx={{ mr: 1 }} />
                    <Typography variant="body1">Processing Audio...</Typography>
                  </Box>
                )}
                {responseReady && (
                  <Grid container spacing={2} direction="column">
                    <Typography
                      variant="body1"
                      sx={{
                        backgroundColor: "#fff9c4",
                        p: 2,
                        borderRadius: "8px",
                        minHeight: "50px",
                        fontSize: { xs: "0.8rem", sm: "1rem" },
                        mb: 2,
                        boxShadow: 2, // Add a subtle shadow to distinguish the sections
                      }}
                    >
                      <Box sx={{ fontWeight: "bold", color: "#2E7D32" }}>
                        Your Prompt:
                      </Box>
                      <Box sx={{ fontStyle: "italic", color: "#444" }}>
                        {userText}
                      </Box>
                    </Typography>
                    
                    <Typography
                      variant="body1"
                      sx={{
                        backgroundColor: "#e8f5e9",
                        p: 2,
                        borderRadius: "8px",
                        minHeight: "50px",
                        fontSize: { xs: "0.8rem", sm: "1rem" },
                        boxShadow: 2, // Add a subtle shadow to distinguish the sections
                      }}
                    >
                      <Box sx={{ fontWeight: "bold", color: "#388e3c" }}>
                        Tiffy's Response:
                      </Box>
                      <Box sx={{ color: "#444" }}>
                        {aiResponse}
                      </Box>
                    </Typography>
                  </Grid>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
