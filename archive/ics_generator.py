#!/usr/bin/env python3
"""
ICS File Generator/Fixer for iOS Calendar Compatibility
Creates properly formatted ICS files that work with iOS Calendar
"""

from datetime import datetime, timedelta
from pathlib import Path
import sys

def create_ios_compatible_ics(events=None, output_file='calendar.ics'):
    """
    Create an iOS-compatible ICS calendar file
    
    Args:
        events: List of event dictionaries with keys:
                - title (required)
                - start (datetime object, required)
                - end (datetime object, optional, defaults to 1 hour after start)
                - description (optional)
                - location (optional)
        output_file: Output filename
    
    Returns:
        Path to created file
    """
    
    # Use sample events if none provided
    if events is None:
        now = datetime.now()
        events = [
            {
                'title': 'Sample Event 1',
                'start': now + timedelta(days=1, hours=9),
                'end': now + timedelta(days=1, hours=10),
                'description': 'This is a test event',
                'location': 'Online'
            },
            {
                'title': 'Sample Event 2',
                'start': now + timedelta(days=2, hours=14),
                'description': 'Another test event'
            }
        ]
    
    # CRITICAL: ICS files MUST use CRLF (\\r\\n) line endings for iOS
    CRLF = '\r\n'
    
    # Required ICS header fields
    ics_lines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',  # REQUIRED
        'PRODID:-//Clawdbot Calendar//EN',  # REQUIRED
        'CALSCALE:GREGORIAN',  # REQUIRED
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Clawdbot Events',
        'X-WR-TIMEZONE:UTC',
    ]
    
    # Add each event
    for i, event in enumerate(events):
        # Generate unique ID (REQUIRED for each event)
        uid = f"event-{i}-{int(datetime.now().timestamp())}@clawdbot.local"
        
        # Get event times
        start = event.get('start')
        if not start:
            continue  # Skip events without start time
        
        end = event.get('end', start + timedelta(hours=1))
        
        # Format dates (REQUIRED format: YYYYMMDDTHHMMSSDatetimeSS)
        dtstamp = datetime.now().strftime('%Y%m%dT%H%M%SZ')  # REQUIRED: Creation timestamp
        dtstart = start.strftime('%Y%m%dT%H%M%S')  # REQUIRED: Event start
        dtend = end.strftime('%Y%m%dT%H%M%S')  # REQUIRED: Event end
        
        # Build event
        event_lines = [
            'BEGIN:VEVENT',
            f'UID:{uid}',  # REQUIRED
            f'DTSTAMP:{dtstamp}',  # REQUIRED
            f'DTSTART:{dtstart}',  # REQUIRED
            f'DTEND:{dtend}',  # REQUIRED
            f'SUMMARY:{event.get("title", "Untitled Event")}',
            'STATUS:CONFIRMED',
            'SEQUENCE:0',
        ]
        
        # Add optional fields
        if event.get('description'):
            # Escape special characters in description
            desc = event['description'].replace('\\', '\\\\').replace(',', '\\,').replace(';', '\\;')
            event_lines.append(f'DESCRIPTION:{desc}')
        
        if event.get('location'):
            event_lines.append(f'LOCATION:{event["location"]}')
        
        event_lines.append('END:VEVENT')
        
        ics_lines.extend(event_lines)
    
    # Close calendar
    ics_lines.append('END:VCALENDAR')
    
    # Join with CRLF - CRITICAL for iOS!
    ics_content = CRLF.join(ics_lines) + CRLF
    
    # Write file
    output_path = Path.home() / 'Downloads' / output_file
    output_path.write_text(ics_content, encoding='utf-8', newline='')
    
    print(f'✅ iOS-compatible ICS file created: {output_path}')
    print(f'📱 Import instructions:')
    print(f'   1. AirDrop this file to your iPhone')
    print(f'   2. Or email it to yourself and open on iPhone')
    print(f'   3. Tap the file to import into Calendar app')
    
    return str(output_path)


def fix_existing_ics(input_file):
    """Fix an existing ICS file to be iOS-compatible"""
    input_path = Path(input_file)
    
    if not input_path.exists():
        print(f'❌ File not found: {input_file}')
        return None
    
    # Read content
    content = input_path.read_text(encoding='utf-8')
    
    # Ensure required fields exist
    if 'VERSION:' not in content:
        print('⚠️ Adding missing VERSION field')
        content = content.replace('BEGIN:VCALENDAR', 'BEGIN:VCALENDAR\r\nVERSION:2.0')
    
    if 'PRODID:' not in content:
        print('⚠️ Adding missing PRODID field')
        content = content.replace('VERSION:', 'PRODID:-//Fixed Calendar//EN\r\nVERSION:')
    
    if 'CALSCALE:' not in content:
        print('⚠️ Adding missing CALSCALE field')
        content = content.replace('VERSION:', 'CALSCALE:GREGORIAN\r\nVERSION:')
    
    # Add UID to events if missing
    if 'UID:' not in content and 'BEGIN:VEVENT' in content:
        print('⚠️ Adding missing UID fields to events')
        import re
        event_count = 0
        for match in re.finditer(r'BEGIN:VEVENT', content):
            uid = f"fixed-event-{event_count}@clawdbot.local"
            # Insert UID after BEGIN:VEVENT
            pos = match.end()
            content = content[:pos] + f'\r\nUID:{uid}' + content[pos:]
            event_count += 1
    
    # Fix line endings to CRLF
    content = content.replace('\r\n', '\n').replace('\n', '\r\n')
    
    # Save fixed version
    output_file = input_path.stem + '_fixed.ics'
    output_path = Path.home() / 'Downloads' / output_file
    output_path.write_text(content, encoding='utf-8', newline='')
    
    print(f'✅ Fixed ICS file created: {output_path}')
    return str(output_path)


if __name__ == '__main__':
    if len(sys.argv) > 1:
        # Fix existing file
        fix_existing_ics(sys.argv[1])
    else:
        # Create sample file
        print('📅 Creating sample iOS-compatible ICS file...')
        create_ios_compatible_ics()
