import sys
from pathlib import Path
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import main


class ContextualChatTests(unittest.TestCase):
    @patch("main.search_knowledge_base", return_value=[])
    @patch("main.load_app_data_for_user", return_value=[])
    @patch("main.requests.post")
    def test_contextual_question_without_app_data_returns_general_answer(
        self, post, load_data, search
    ):
        response = Mock()
        response.json.return_value = {"response": "Use labels and filters to organize your inbox."}
        post.return_value = response
        request = main.ContextualAskRequest(
            query="How do I organize my Gmail inbox effectively?",
            user_id="user-1",
        )

        result = main.ask_contextual(request)

        self.assertEqual(
            result["answer"],
            "Use labels and filters to organize your inbox."
        )
        self.assertEqual(result["query"], request.query)
        self.assertEqual(result["user_id"], "user-1")
        self.assertEqual(result["context_used"], 0)
        self.assertFalse(result["has_app_data"])
        self.assertEqual(post.call_args.kwargs["json"]["prompt"], request.query)
        load_data.assert_called_once_with("user-1")
        search.assert_called_once_with(request.query)

    @patch("main.search_knowledge_base", return_value=[])
    @patch("main.load_app_data_for_user")
    @patch("main.requests.post")
    def test_contextual_question_only_includes_requesting_users_data(
        self, post, load_data, search
    ):
        response = Mock()
        response.json.return_value = {"response": "You have one urgent email."}
        post.return_value = response
        load_data.side_effect = lambda user_id: (
            [{"subject": "Project update", "is_urgent": True}]
            if user_id == "user-1"
            else [{"subject": "Private message"}]
        )

        result = main.ask_contextual(
            main.ContextualAskRequest(
                query="What emails need attention?",
                user_id="user-1",
            )
        )

        self.assertTrue(result["has_app_data"])
        self.assertEqual(result["context_used"], 1)
        prompt = post.call_args.kwargs["json"]["prompt"]
        self.assertIn("Project update", prompt)
        self.assertNotIn("Private message", prompt)

    @patch("main.store_app_data")
    def test_index_app_data_persists_data_for_requested_user(self, store):
        result = main.index_app_data(
            main.AppDataIndexRequest(
                user_id="user-1",
                data_type="email",
                data_list=[{"subject": "Project update"}],
            )
        )

        self.assertEqual(result["status"], "success")
        self.assertEqual(result["indexed_count"], 1)
        store.assert_called_once_with(
            "user-1",
            "email",
            [{"subject": "Project update"}],
        )

    @patch("main.delete_app_data_for_user")
    def test_clear_app_data_deletes_only_the_requested_user(self, delete):
        result = main.clear_app_data("user-1")

        self.assertEqual(result["status"], "success")
        delete.assert_called_once_with("user-1")

    @patch("main.load_app_data_for_user", return_value=[])
    def test_suggestions_endpoint_returns_contract_and_respects_limit(self, _load):
        result = main.get_suggestions(
            main.SuggestionsRequest(user_id="user-1", max_suggestions=2)
        )

        self.assertEqual(len(result["suggestions"]), 2)
        self.assertEqual(result["userId"], "user-1")
        self.assertEqual(result["appDataCount"], 0)
        self.assertEqual(result["context"], "general")

    def test_recommendations_exclude_existing_skills_and_match_expected_contract(self):
        result = main.recommend(
            main.RecommendationRequest(
                user_messages=["I need to organize Gmail and handle email faster."],
                existing_skills=["communication"],
                max_recommendations=3,
            )
        )

        self.assertEqual(len(result["recommendations"]), 3)
        self.assertEqual(result["recommendations"][0]["skill_id"], "gmail-productivity")
        self.assertNotIn(
            "communication",
            [item["skill_id"] for item in result["recommendations"]],
        )
        self.assertEqual(result["user_messages_count"], 1)
        self.assertIn("academic_score", result["recommendations"][0])

    @patch("main.search_knowledge_base", return_value=[
        {"title": "Inbox guide", "content": "Use filters and labels.", "source": "guide.md"}
    ])
    @patch("main.requests.post")
    def test_knowledge_base_documents_are_included_in_prompt(self, post, search):
        response = Mock()
        response.json.return_value = {"response": "Create filters and labels."}
        post.return_value = response

        result = main.ask(main.AskRequest(query="How to organize inbox?"))

        self.assertEqual(result["sources"], ["guide.md"])
        self.assertIn("Use filters and labels.", post.call_args.kwargs["json"]["prompt"])


if __name__ == "__main__":
    unittest.main()
