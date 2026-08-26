from infrastructure.InstagramReelParser import InstagramBot

def main():
    test = InstagramBot()
    test.parse_json_instagram("data\saved_collections.json")



if __name__ == "__main__":
    main()
