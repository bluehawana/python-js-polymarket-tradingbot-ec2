#!/usr/bin/env python3
"""
Gmail Calendar Assistant for Clawdbot
Scans Gmail for events, meetings, and activities, then creates calendar entries
"""

import imaplib
import email
from email.header import decode_header
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import re
from datetime import datetime, timedelta
import json
import os
from pathlib import Path

# Configuration
GMAIL_USER = 'leeharvad@gmail.com'
GMAIL_APP_PASSWORD = 'vsdclxhjnklrccsf'
IMAP_SERVER = 'imap.gmail.com'
SMTP_SERVER = 'smtp.gmail.com'
SMTP_PORT = 587

# Event detection patterns
EVENT_KEYWORDS = [
    'meeting', 'invitation', 'invite', 'calendar', 'event', 'webinar',
    'interview', 'appointment', 'call', 'conference', 'session',
    'möte', 'sammanträde', 'träff', 'inbjudan', 'kalender'
]

DATE_PATTERNS = [
    r'(\d{4}-\d{2}-\d{2})',  # YYYY-MM-DD
    r'(\d{1,2}/\d{1,2}/\d{4})',  # DD/MM/YYYY
    r'(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4})',  # D Month YYYY
    r'(\d{1,2}:\d{2})',  # HH:MM time
]

class GmailCalendarAssistant:
    def __init__(self):
        self.events_file = Path.home() / '.clawdbot' / 'calendar_events.json'
        self.events = self._load_events()
    
    def _load_events(self):
        if self.events_file.exists():
            with open(self.events_file, 'r') as f:
                return json.load(f)
        return {'events': [], 'last_scan': None}
    
    def _save_events(self):
        self.events_file.parent.mkdir(exist_ok=True)
        with open(self.events_file, 'w') as f:
            json.dump(self.events, f, indent=2, default=str)
    
    def connect_imap(self):
        """Connect to Gmail via IMAP"""
        try:
            mail = imaplib.IMAP4_SSL(IMAP_SERVER)
            mail.login(GMAIL_USER, GMAIL_APP_PASSWORD)
            print(f'✅ Connected to Gmail as {GMAIL_USER}')
            return mail
        except Exception as e:
            print(f'❌ IMAP connection failed: {e}')
            return None
    
    def scan_for_events(self, days_back=7):
        """Scan Gmail for event-related emails"""
        mail = self.connect_imap()
        if not mail:
            return []
        
        found_events = []
        
        try:
            mail.select('INBOX')
            
            # Search for recent emails
            date_since = (datetime.now() - timedelta(days=days_back)).strftime('%d-%b-%Y')
            
            for keyword in EVENT_KEYWORDS[:5]:  # Check first 5 keywords
                try:
                    _, messages = mail.search(None, f'(SINCE "{date_since}" SUBJECT "{keyword}")')
                    
                    for msg_id in messages[0].split()[:10]:  # Limit to 10 per keyword
                        _, msg_data = mail.fetch(msg_id, '(RFC822)')
                        email_body = msg_data[0][1]
                        msg = email.message_from_bytes(email_body)
                        
                        event = self._extract_event_from_email(msg)
                        if event:
                            found_events.append(event)
                except Exception as e:
                    print(f'⚠️ Error searching for "{keyword}": {e}')
            
            mail.logout()
            
            # Deduplicate events
            unique_events = self._deduplicate_events(found_events)
            
            # Update stored events
            self.events['events'].extend(unique_events)
            self.events['last_scan'] = datetime.now().isoformat()
            self._save_events()
            
            return unique_events
            
        except Exception as e:
            print(f'❌ Error scanning emails: {e}')
            return []
    
    def _extract_event_from_email(self, msg):
        """Extract event details from an email"""
        try:
            subject = decode_header(msg['Subject'])[0][0]
            if isinstance(subject, bytes):
                subject = subject.decode()
            
            from_addr = msg['From']
            date_received = msg['Date']
            
            # Get email body
            body = ''
            if msg.is_multipart():
                for part in msg.walk():
                    if part.get_content_type() == 'text/plain':
                        body = part.get_payload(decode=True).decode(errors='ignore')
                        break
            else:
                body = msg.get_payload(decode=True).decode(errors='ignore')
            
            # Check for ICS attachment
            ics_event = self._parse_ics_attachment(msg)
            if ics_event:
                return ics_event
            
            # Extract dates and times from body
            dates = []
            times = []
            for pattern in DATE_PATTERNS[:2]:
                dates.extend(re.findall(pattern, body, re.IGNORECASE))
            for pattern in DATE_PATTERNS[3:]:
                times.extend(re.findall(pattern, body, re.IGNORECASE))
            
            if dates or any(kw in subject.lower() for kw in EVENT_KEYWORDS):
                return {
                    'title': subject,
                    'from': from_addr,
                    'date_received': date_received,
                    'dates_found': dates[:3],
                    'times_found': times[:3],
                    'source': 'gmail',
                    'body_preview': body[:200]
                }
            
            return None
            
        except Exception as e:
            print(f'⚠️ Could not parse email: {e}')
            return None
    
    def _parse_ics_attachment(self, msg):
        """Parse ICS calendar attachment"""
        for part in msg.walk():
            if part.get_content_type() == 'text/calendar':
                ics_data = part.get_payload(decode=True).decode(errors='ignore')
                # Basic ICS parsing
                event = {}
                for line in ics_data.split('\n'):
                    if line.startswith('SUMMARY:'):
                        event['title'] = line[8:].strip()
                    elif line.startswith('DTSTART'):
                        event['start'] = line.split(':')[-1].strip()
                    elif line.startswith('DTEND'):
                        event['end'] = line.split(':')[-1].strip()
                    elif line.startswith('LOCATION'):
                        event['location'] = line.split(':')[-1].strip()
                if event:
                    event['source'] = 'ics_attachment'
                    return event
        return None
    
    def _deduplicate_events(self, events):
        """Remove duplicate events"""
        seen = set()
        unique = []
        for event in events:
            key = event.get('title', '')[:50]
            if key not in seen:
                seen.add(key)
                unique.append(event)
        return unique
    
    def get_upcoming_events(self):
        """Get all stored events"""
        return self.events.get('events', [])
    
    def generate_summary(self):
        """Generate a summary of found events"""
        events = self.get_upcoming_events()
        if not events:
            return '📭 No events found in recent emails.'
        
        summary = f'📅 **Found {len(events)} Events/Meetings:**\n\n'
        for i, event in enumerate(events[:10], 1):
            title = event.get("title", "Untitled")
            summary += f'{i}. **{title}**\n'
            if event.get('dates_found'):
                dates_str = ', '.join(event['dates_found'][:2])
                summary += f'   📆 Dates: {dates_str}\n'
            if event.get('times_found'):
                times_str = ', '.join(event['times_found'][:2])
                summary += f'   ⏰ Times: {times_str}\n'
            if event.get('location'):
                summary += f'   📍 Location: {event["location"]}\n'
            if event.get('start'):
                summary += f'   🕐 Start: {event["start"]}\n'
            summary += '\n'
        
        return summary
    
    def send_summary_email(self, to_email='hongzhili01@gmail.com'):
        """Send event summary via email"""
        summary = self.generate_summary()
        
        try:
            msg = MIMEMultipart()
            msg['From'] = GMAIL_USER
            msg['To'] = to_email
            msg['Subject'] = f'📅 Daily Events Summary - {datetime.now().strftime("%Y-%m-%d")}'
            
            msg.attach(MIMEText(summary, 'plain'))
            
            server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
            server.starttls()
            server.login(GMAIL_USER, GMAIL_APP_PASSWORD)
            server.send_message(msg)
            server.quit()
            
            print(f'✅ Summary email sent to {to_email}')
            return True
        except Exception as e:
            print(f'❌ Failed to send email: {e}')
            return False
    
    def generate_ics_file(self, filename='calendar_events.ics'):
        """Generate iOS-compatible ICS calendar file"""
        events = self.get_upcoming_events()
        if not events:
            print('❌ No events to export')
            return None
        
        # ICS file must use CRLF line endings for iOS compatibility
        CRLF = '\r\n'
        
        # Start building ICS content
        ics_lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Clawdbot Calendar Assistant//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'X-WR-CALNAME:Clawdbot Events',
            'X-WR-TIMEZONE:UTC',
        ]
        
        for event in events:
            # Generate unique ID
            event_id = f"{hash(event.get('title', '') + str(event.get('date_received', '')))}@clawdbot.local"
            
            # Parse dates and times
            start_dt = self._parse_event_datetime(event)
            end_dt = start_dt + timedelta(hours=1) if start_dt else None
            
            if not start_dt:
                continue  # Skip events without parseable dates
            
            # Format dates for ICS (YYYYMMDDTHHMMSS format)
            dtstamp = datetime.now().strftime('%Y%m%dT%H%M%SZ')
            dtstart = start_dt.strftime('%Y%m%dT%H%M%S')
            dtend = end_dt.strftime('%Y%m%dT%H%M%S')
            
            ics_lines.extend([
                'BEGIN:VEVENT',
                f'UID:{event_id}',
                f'DTSTAMP:{dtstamp}',
                f'DTSTART:{dtstart}',
                f'DTEND:{dtend}',
                f'SUMMARY:{event.get("title", "Untitled Event")}',
                f'DESCRIPTION:Source: {event.get("source", "gmail")}\\nFrom: {event.get("from", "Unknown")}',
                'STATUS:CONFIRMED',
                'SEQUENCE:0',
            ])
            
            if event.get('location'):
                ics_lines.append(f'LOCATION:{event["location"]}')
            
            ics_lines.append('END:VEVENT')
        
        ics_lines.append('END:VCALENDAR')
        
        # Join with CRLF for iOS compatibility
        ics_content = CRLF.join(ics_lines) + CRLF
        
        # Write to file
        output_path = Path.home() / 'Downloads' / filename
        try:
            with open(output_path, 'w', encoding='utf-8', newline='') as f:
                f.write(ics_content)
            print(f'✅ ICS file created: {output_path}')
            return str(output_path)
        except Exception as e:
            print(f'❌ Failed to write ICS file: {e}')
            return None
    
    def _parse_event_datetime(self, event):
        """Parse event datetime from various formats"""
        # If we have proper start time from ICS attachment
        if event.get('start'):
            try:
                # Handle YYYYMMDDTHHMMSS format
                start_str = event['start'].replace('Z', '')
                if 'T' in start_str:
                    return datetime.strptime(start_str.split('T')[0] + start_str.split('T')[1][:6], '%Y%m%d%H%M%S')
                return datetime.strptime(start_str, '%Y%m%d')
            except:
                pass
        
        # Try to parse from found dates
        if event.get('dates_found'):
            date_str = event['dates_found'][0]
            time_str = event.get('times_found', ['09:00'])[0] if event.get('times_found') else '09:00'
            
            try:
                # Try YYYY-MM-DD format
                if re.match(r'\d{4}-\d{2}-\d{2}', date_str):
                    dt_str = f'{date_str} {time_str}'
                    return datetime.strptime(dt_str, '%Y-%m-%d %H:%M')
                # Try DD/MM/YYYY format
                elif re.match(r'\d{1,2}/\d{1,2}/\d{4}', date_str):
                    dt_str = f'{date_str} {time_str}'
                    return datetime.strptime(dt_str, '%d/%m/%Y %H:%M')
            except:
                pass
        
        # Default to tomorrow at 9 AM if we can't parse
        return datetime.now() + timedelta(days=1, hours=9)


def main():
    """Main function - run event scan"""
    print('🔍 Starting Gmail Calendar Assistant...')
    print('=' * 50)
    
    assistant = GmailCalendarAssistant()
    
    # Scan for events
    print('📧 Scanning Gmail for events...')
    new_events = assistant.scan_for_events(days_back=7)
    print(f'✅ Found {len(new_events)} new events')
    
    # Generate and print summary
    print('\n' + assistant.generate_summary())
    
    # Generate ICS file
    print('\n📅 Generating iOS-compatible calendar file...')
    ics_path = assistant.generate_ics_file()
    if ics_path:
        print(f'✅ Calendar file ready: {ics_path}')
        print('💡 You can now import this file into iOS Calendar!')
    
    return new_events


if __name__ == '__main__':
    main()
