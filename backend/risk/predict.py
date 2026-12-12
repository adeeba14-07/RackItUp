import os

# NOTE: Because the Adaption LoRA adapter cannot be called directly via the standard API,
# we are using the fallback rules for the live code. The live Adaption Interface URL 
# can be used separately in the frontend if needed.

def get_risk_assessment(severity_dict, weather_info):
    """
    Takes YOLO severity and weather, returns the risk assessment.
    Using the fallback rules to guarantee the demo works.
    """
    
    severe = severity_dict.get("severe", 0)
    moderate = severity_dict.get("moderate", 0)
    minor = severity_dict.get("minor", 0)
    
    has_heavy_rain = "rain" in weather_info.lower() or "mm" in weather_info.lower()
    
    # Logic Rules based on your dataset
    if severe > 0 and has_heavy_rain:
        return "Priority: Urgent. Reason: Severe cracks combined with heavy rain risk water reaching the steel. High traffic adds immense stress. Action: Inspect within 48 hours and consider limiting heavy vehicle use."
    
    elif severe > 0:
        return "Priority: High. Reason: Severe structural cracking requires immediate attention. Action: Arrange for an inspection by a qualified engineer within 7 days."
        
    elif moderate > 0 and has_heavy_rain:
        return "Priority: High. Reason: Moderate cracks with significant rainfall can lead to water ingress. Action: Arrange for an inspection within 7 days."
        
    elif moderate > 0:
        return "Priority: Medium. Reason: Moderate cracks observed but dry conditions slow degradation. Action: Schedule an inspection within 30 days."
        
    elif minor > 0 and has_heavy_rain:
        return "Priority: Medium. Reason: Minor cracking combined with heavy monsoon rain. Action: Schedule an inspection within 30 days."
        
    else:
        return "Priority: Low. Reason: Minor surface cracks with no environmental stressors. Action: Monitor at next scheduled inspection."

# --- TEST BLOCK ---
if __name__ == "__main__":
    # Simulating a YOLO output of 3 severe cracks
    mock_severity = {"severe": 3, "moderate": 1, "minor": 0}
    mock_weather = "140mm rain last week, coastal, high traffic"
    
    result = get_risk_assessment(mock_severity, mock_weather)
    print("--- ADAPTION BRAIN OUTPUT ---")
    print(result)