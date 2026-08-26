from dataclasses import dataclass


@dataclass
class InstagramBot:
    """
    Connect to Instagram and retrieve data from
    
    """
    pass


    def collect_list_reels(self, json_file):
    
        pass

    def parse_json_instagram(self, json_file):
        with open(json_file) as f:
            content = f.read()
            print(content)
