from flask import Flask, jsonify, request
from flask_cors import CORS
import openai
from youtube_transcript_api import YouTubeTranscriptApi
import fitz
from dotenv import load_dotenv
import os
import logging
from logging.handlers import RotatingFileHandler
from werkzeug.exceptions import HTTPException
import traceback

load_dotenv()
client=openai.OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

app = Flask(__name__)
CORS(app)  # Allow all origins for development

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
handler = RotatingFileHandler('app.log', maxBytes=10000, backupCount=1)
handler.setLevel(logging.INFO)
formatter = logging.Formatter('%(asctime)s - %(name)s - %(levelname)s - %(message)s')
handler.setFormatter(formatter)
app.logger.addHandler(handler)

def get_summary(prompt):
    try:
        app.logger.info("Sending request to OpenAI API")
        response = client.chat.completions.create(
            model="gpt-3.5-turbo",
            messages=[
                {"role": "system", "content": "You are a helpful assistant that summarizes text."},
                {"role": "user", "content": prompt}
            ],
            max_tokens=300
        )
        if not response.choices or not response.choices[0].message.content:
            raise ValueError("Empty response from OpenAI API")
        return response.choices[0].message.content
    except Exception as e:
        app.logger.error(f"Error in get_summary: {str(e)}\n{traceback.format_exc()}")
        raise

@app.route('/summarize/text', methods=['POST'])
def summarize_text():
    try:
        app.logger.info("Received request to /summarize/text")
        if not request.is_json:
            app.logger.error("Request must be JSON")
            return jsonify({'error': 'Request must be JSON'}), 400
            
        data = request.get_json()
        text = data.get('text', '').strip()
        
        if not text:
            app.logger.error("No text provided in request")
            return jsonify({'error': 'No text provided'}), 400
            
        app.logger.info(f"Processing text summary (length: {len(text)})")
        prompt = f"Summarize the following text concisely:\n\n{text}"
        summary = get_summary(prompt)
        return jsonify({'summary': summary})
        
    except Exception as e:
        app.logger.error(f"Error in summarize_text: {str(e)}\n{traceback.format_exc()}")
        return jsonify({
            'error': 'Failed to process text summary',
            'details': str(e)
        }), 500

@app.route('/summarize/pdf', methods=['POST'])
def summarize_pdf():
    try:
        app.logger.info("Received request to /summarize/pdf")
        
        if 'file' not in request.files:
            app.logger.error("No file part in the request")
            return jsonify({'error': 'No file part'}), 400
            
        file = request.files['file']
        if file.filename == '':
            app.logger.error("No selected file")
            return jsonify({'error': 'No selected file'}), 400
            
        if not file.filename.lower().endswith('.pdf'):
            app.logger.error("File is not a PDF")
            return jsonify({'error': 'File must be a PDF'}), 400
            
        try:
            file_content = file.read()
            if not file_content:
                raise ValueError("Uploaded file is empty")
                
            doc = fitz.open(stream=file_content, filetype="pdf")
            text = ""
            for page in doc:
                text += page.get_text()
                
            if not text.strip():
                raise ValueError("Could not extract text from PDF")
                
            app.logger.info(f"Extracted {len(text)} characters from PDF")
            prompt = f"Summarize the following document concisely:\n\n{text[:15000]}"  # Limit to first 15k chars
            summary = get_summary(prompt)
            return jsonify({'summary': summary})
            
        except Exception as e:
            app.logger.error(f"PDF processing error: {str(e)}\n{traceback.format_exc()}")
            return jsonify({
                'error': 'Failed to process PDF',
                'details': str(e)
            }), 400
            
    except Exception as e:
        app.logger.error(f"Unexpected error in summarize_pdf: {str(e)}\n{traceback.format_exc()}")
        return jsonify({
            'error': 'An unexpected error occurred while processing the PDF'
        }), 500
   
@app.route('/summarize/youtube', methods=['POST'])
def summarize_youtube():
    try:
        app.logger.info("Received request to /summarize/youtube")
        
        if not request.is_json:
            app.logger.error("Request must be JSON")
            return jsonify({'error': 'Request must be JSON'}), 400
            
        data = request.get_json()
        video_url = data.get('video_url', '').strip()
        
        if not video_url:
            app.logger.error("No YouTube URL provided")
            return jsonify({'error': 'No YouTube URL provided'}), 400
            
        try:
            # Extract video ID more robustly
            if 'youtube.com/watch?v=' in video_url:
                video_id = video_url.split('v=')[1].split('&')[0]
            elif 'youtu.be/' in video_url:
                video_id = video_url.split('youtu.be/')[1].split('?')[0]
            else:
                video_id = video_url
                
            app.logger.info(f"Fetching transcript for video ID: {video_id}")
            
            try:
                transcript_list = YouTubeTranscriptApi.get_transcript(video_id)
            except Exception as e:
                app.logger.error(f"Failed to get transcript: {str(e)}")
                return jsonify({
                    'error': 'Could not retrieve transcript. Make sure the video has captions enabled.'
                }), 400
                
            transcript = " ".join([entry['text'] for entry in transcript_list])
            
            if not transcript.strip():
                raise ValueError("Transcript is empty")
                
            app.logger.info(f"Successfully retrieved transcript (length: {len(transcript)})")
            
            prompt = f"Summarize the following YouTube video transcript concisely:\n\n{transcript[:15000]}"  # Limit to first 15k chars
            summary = get_summary(prompt)
            return jsonify({'summary': summary})
            
        except Exception as e:
            app.logger.error(f"YouTube processing error: {str(e)}\n{traceback.format_exc()}")
            return jsonify({
                'error': 'Failed to process YouTube video',
                'details': str(e)
            }), 400
            
    except Exception as e:
        app.logger.error(f"Unexpected error in summarize_youtube: {str(e)}\n{traceback.format_exc()}")
        return jsonify({
            'error': 'An unexpected error occurred while processing the YouTube video'
        }), 500

@app.errorhandler(404)
def not_found_error(error):
    return jsonify({'error': 'Endpoint not found'}), 404

@app.errorhandler(500)
def internal_error(error):
    app.logger.error(f"Internal server error: {str(error)}\n{traceback.format_exc()}")
    return jsonify({
        'error': 'Internal server error',
        'message': 'An unexpected error occurred. Please try again later.'
    }), 500

if __name__ == '__main__':
    app.logger.info("Starting Flask server...")
    app.run(debug=True, host='0.0.0.0', port=5000)