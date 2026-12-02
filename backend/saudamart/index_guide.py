from .GuideIndex import GuideIndex
from .Settings import Settings


if __name__ == "__main__":
    settings = Settings()
    count = GuideIndex(settings.guide_index, settings.model_cache).build()
    print(f"Indexed {count} guide sections in {settings.guide_index}")
