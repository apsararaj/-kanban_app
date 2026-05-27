<?php

namespace Tests\Feature;

use App\Events\CardMoved;
use App\Models\Board;
use App\Models\Card;
use App\Models\Column;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Tests\TestCase;

class CardMoveTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_move_card_and_it_broadcasts_event()
    {
        // Suppress and assert events
        Event::fake();

        // 1. Create a user
        $user = User::create([
            'name' => 'Jane Doe',
            'email' => 'jane@example.com',
            'password' => bcrypt('password'),
        ]);

        // 2. Create board owned by user
        $board = Board::create([
            'name' => 'My Kanban',
            'owner_id' => $user->id,
        ]);

        // 3. Create two columns
        $column1 = Column::create([
            'board_id' => $board->id,
            'name' => 'To Do',
            'position' => 0,
        ]);

        $column2 = Column::create([
            'board_id' => $board->id,
            'name' => 'In Progress',
            'position' => 1,
        ]);

        // 4. Create a card in column 1
        $card = Card::create([
            'column_id' => $column1->id,
            'title' => 'Initial Task',
            'description' => 'A simple task to move',
            'position' => 0,
            'created_by' => $user->id,
        ]);

        // 5. Authed request to move card
        $token = $user->createToken('test_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->patchJson("/api/cards/{$card->id}/move", [
                'column_id' => $column2->id,
                'position' => 0,
            ]);

        $response->assertStatus(200);

        // 6. Assert DB reflects movement
        $this->assertDatabaseHas('cards', [
            'id' => $card->id,
            'column_id' => $column2->id,
            'position' => 0,
        ]);

        // 7. Assert CardMoved event was dispatched with correct boardId
        Event::assertDispatched(CardMoved::class, function ($event) use ($board, $card, $column2) {
            return $event->boardId === $board->id &&
                   $event->data['card_id'] == $card->id &&
                   $event->data['new_column_id'] == $column2->id;
        });
    }

    public function test_unauthorized_user_cannot_move_card()
    {
        $owner = User::create([
            'name' => 'Owner',
            'email' => 'owner@example.com',
            'password' => bcrypt('password'),
        ]);

        $otherUser = User::create([
            'name' => 'Other',
            'email' => 'other@example.com',
            'password' => bcrypt('password'),
        ]);

        $board = Board::create([
            'name' => 'My Kanban',
            'owner_id' => $owner->id,
        ]);

        $column1 = Column::create([
            'board_id' => $board->id,
            'name' => 'To Do',
            'position' => 0,
        ]);

        $card = Card::create([
            'column_id' => $column1->id,
            'title' => 'Task',
            'position' => 0,
            'created_by' => $owner->id,
        ]);

        // Attempt movement as otherUser (who is not owner nor member)
        $token = $otherUser->createToken('test_token')->plainTextToken;

        $response = $this->withHeader('Authorization', 'Bearer ' . $token)
            ->patchJson("/api/cards/{$card->id}/move", [
                'column_id' => $column1->id,
                'position' => 1,
            ]);

        $response->assertStatus(403);
    }
}
