import React, { useState, useRef, useEffect } from "react";
import axios from "axios";
import { 
  Button, 
  Typography, 
  Card, 
  CardContent, 
  Box, 
  CircularProgress,
  Container,
  Grid
} from "@mui/material";
import MicIcon from '@mui/icons-material/Mic';
import MicOffIcon from '@mui/icons-material/MicOff';
import AttachMoneyIcon from '@mui/icons-material/AttachMoney';

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;
const API_KEY = import.meta.env.VITE_ELEVEN_LABS_API_KEY;
const ELEVEN_LABS_VOICE_ID = import.meta.env.VITE_ELEVEN_LABS_VOICE_ID;
const MAX_LISTENING_DURATION = 300000; // 5 minutes

export default function AiBot() {
  // State variables for tracking UI and data flow
  const [listening, setListening] = useState(false);
  const [recognizedText, setRecognizedText] = useState("");
  const [aiResponse, setAiResponse] = useState("");
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [responseReady, setResponseReady] = useState(false);

  // Refs for managing the audio player, timeouts, and speech recognition
  const audioRef = useRef(null);
  const listeningTimeoutRef = useRef(null);
  const debounceTimerRef = useRef(null);
  const recognitionRef = useRef(null);

  // Initialize SpeechRecognition only once, ensuring it doesn't get recreated on each render
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.interimResults = false;
      recognitionRef.current.continuous = false;
      recognitionRef.current.lang = "en-US";

      // Event handler for when speech recognition has a result
      recognitionRef.current.onresult = (event) => {
        const transcript = event.results[0][0].transcript;
        setRecognizedText(transcript);  // Set recognized text in state
        sendTextToBackend(transcript);  // Send recognized text for AI processing
      };

      // Error handling for speech recognition
      recognitionRef.current.onerror = (event) => {
        console.error("Speech recognition error", event.error);
      };
    } else {
      console.error("Browser does not support SpeechRecognition");
    }
  }, []);

  // Function to start speech recognition after debounce period
  const startRecognition = () => {
    setListening(true);
    setRecognizedText("");  // Clear any previously recognized text
    setAiResponse("");      // Clear previous AI response
    if (audioRef.current) {
      audioRef.current.pause();  // Stop any previous audio
      audioRef.current = null;
    }
    if (recognitionRef.current) {
      recognitionRef.current.start();  // Start speech recognition
    }
    // Set a timeout to stop recognition after MAX_LISTENING_DURATION (5 minutes)
    listeningTimeoutRef.current = setTimeout(() => {
      if (listening) {
        stopRecognition();
      }
    }, MAX_LISTENING_DURATION);
  };

  // Function to stop speech recognition immediately
  const stopRecognition = () => {
    setListening(false);  // Update UI to show not listening
    if (recognitionRef.current) {
      recognitionRef.current.stop();  // Stop recognition immediately
    }
    if (listeningTimeoutRef.current) {
      clearTimeout(listeningTimeoutRef.current);  // Clear the timeout to stop after MAX_LISTENING_DURATION
    }
  };

  // Mouse down event handler that triggers speech recognition with a debounce of 500ms
  const handleMouseDown = () => {
    // Set a debounce timer to start recognition only if button is held for 500ms
    debounceTimerRef.current = setTimeout(() => {
      startRecognition();  // Start speech recognition after debounce
      debounceTimerRef.current = null;  // Reset debounce timer
    }, 500);
  };

  // Mouse up event handler to stop recognition immediately if it is already started
  const handleMouseUp = () => {
    // If debounce timer is set, cancel it
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    // If recognition is in progress, stop it immediately
    if (listening) {
      stopRecognition();
    }
  };

  // Touch event handlers for mobile devices
  const handleTouchStart = (e) => {
    e.preventDefault(); // Prevent default touch behavior
    handleMouseDown();
  };

  const handleTouchEnd = (e) => {
    e.preventDefault(); // Prevent default touch behavior
    handleMouseUp();
  };

  // Function to send the recognized text to the backend for AI processing
  const sendTextToBackend = async (text) => {
    try {
      setLoadingAudio(true);  // Set loading state while awaiting AI response
      const res = await axios.post(`${BACKEND_URL}/ai-process`, { text });
      setAiResponse(res.data.response);  // Set the response from the backend
      callElevenLabsTTS(res.data.response);  // Call TTS to convert the response to speech
    } catch (error) {
      console.error("Error processing AI text", error);  // Handle any errors from backend call
    }
  };

  // Function to call Eleven Labs TTS API to convert text to speech
  const callElevenLabsTTS = async (text) => {
    setResponseReady(false);  // Set response state to false while audio is loading
    setLoadingAudio(true);  // Show loading spinner for audio

    // Stop any ongoing audio playback
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    const ttsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${ELEVEN_LABS_VOICE_ID}`;
    const ssmlText = `<speak>${text}</speak>`;  // Wrap text in SSML for TTS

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

      const audioBlob = await response.blob();  // Get audio blob from TTS API
      const audioUrl = URL.createObjectURL(audioBlob);  // Create a URL for the audio

      const audio = new Audio(audioUrl);  // Create a new audio object

      // Stop any existing audio playback
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }

      // Play the audio once it's ready
      audio.onloadeddata = () => {
        setLoadingAudio(false);  // Set loading to false once the audio is loaded
        setResponseReady(true);  // Indicate that the response is ready
        audio.play();  // Start playing the audio
      };

      // Store reference to the current audio
      audioRef.current = audio;
    } catch (error) {
      console.error("Error in ElevenLabs TTS:", error);  // Handle any errors from the TTS API
      setLoadingAudio(false);  // Stop the loading spinner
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
                  onMouseDown={handleMouseDown}
                  onMouseUp={handleMouseUp}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  startIcon={listening ? <MicIcon /> : <MicOffIcon />}
                  sx={{
                    py: 1.5,
                    px: 3,
                    fontSize: { xs: "0.9rem", sm: "1rem" },
                    touchAction: "none", // Prevent default touch actions
                  }}
                >
                  {listening ? "Listening..." : "Hold to Speak"}
                </Button>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom sx={{ color: "#2E7D32", fontSize: { xs: "1rem", sm: "1.2rem" } }}>
                  Your Prompt:
                </Typography>
                <Typography
                  variant="body1"
                  sx={{
                    backgroundColor: "#e8f5e9",
                    p: 2,
                    borderRadius: "8px",
                    minHeight: "50px",
                    fontSize: { xs: "0.8rem", sm: "1rem" },
                  }}
                >
                  {recognizedText}  {/* Display the recognized speech */}
                </Typography>
              </Grid>
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom sx={{ color: "#2E7D32", fontSize: { xs: "1rem", sm: "1.2rem" } }}>
                  Tiffany's Response:
                </Typography>
                {loadingAudio && (
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100px" }}>
                    <CircularProgress size={36} color="success" sx={{ mr: 1 }} />
                    <Typography variant="body1">Loading ...</Typography>
                  </Box>
                )}
                {responseReady && (
                  <Typography
                    variant="body1"
                    sx={{
                      backgroundColor: "#fff9c4",
                      p: 2,
                      borderRadius: "8px",
                      minHeight: "50px",
                      fontSize: { xs: "0.8rem", sm: "1rem" },
                      mb: 2,
                    }}
                  >
                    {aiResponse}  {/* Display the AI response */}
                  </Typography>
                )}
                {loadingAudio && (
                  <Typography variant="body2" sx={{ textAlign: "center", color: "#757575" }}>
                    Awaiting response...
                  </Typography>
                )}
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
}
