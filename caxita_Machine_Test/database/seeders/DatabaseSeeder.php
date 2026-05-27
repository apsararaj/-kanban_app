<?php

namespace Database\Seeders;

use App\Models\User;
// use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // 1. Create Users
        $user1 = User::create([
            'name' => 'User One',
            'email' => 'user1@example.com',
            'password' => bcrypt('password'),
        ]);

        $user2 = User::create([
            'name' => 'User Two',
            'email' => 'user2@example.com',
            'password' => bcrypt('password'),
        ]);

        // 2. Create Board
        $board = \App\Models\Board::create([
            'name' => 'Development LiveBoard',
            'owner_id' => $user1->id,
        ]);

        // 3. Add User Two as Board Member
        $board->members()->attach($user2->id);

        // 4. Create Columns
        $todoCol = \App\Models\Column::create([
            'board_id' => $board->id,
            'name' => 'To Do',
            'position' => 0,
        ]);

        $inProgressCol = \App\Models\Column::create([
            'board_id' => $board->id,
            'name' => 'In Progress',
            'position' => 1,
        ]);

        $doneCol = \App\Models\Column::create([
            'board_id' => $board->id,
            'name' => 'Done',
            'position' => 2,
        ]);

        // 5. Create Cards
        \App\Models\Card::create([
            'column_id' => $todoCol->id,
            'title' => 'Implement React Frontend',
            'description' => 'Build the Kanban columns, cards, and styling.',
            'position' => 0,
            'assigned_to' => null,
            'created_by' => $user1->id,
        ]);

        \App\Models\Card::create([
            'column_id' => $todoCol->id,
            'title' => 'Write Component Tests',
            'description' => 'Verify board loading using Jest.',
            'position' => 1,
            'assigned_to' => null,
            'created_by' => $user1->id,
        ]);

        \App\Models\Card::create([
            'column_id' => $inProgressCol->id,
            'title' => 'Configure Soketi WebSockets',
            'description' => 'Listen to CardMoved events and handle real-time broadcasts.',
            'position' => 0,
            'assigned_to' => $user2->id,
            'created_by' => $user1->id,
        ]);

        \App\Models\Card::create([
            'column_id' => $doneCol->id,
            'title' => 'Laravel 12 Project Initialization',
            'description' => 'Set up skeleton API app and environment files.',
            'position' => 0,
            'assigned_to' => $user1->id,
            'created_by' => $user1->id,
        ]);
    }
}
