import os
import pandas as pd
import matplotlib.pyplot as plt
import numpy as np

def main():
    log_dir = os.path.join(os.path.dirname(__file__), "..", "artifacts", "rl_agent")
    
    # Find all monitor files
    monitor_files = [f for f in os.listdir(log_dir) if f.endswith(".monitor.csv")]
    if not monitor_files:
        print("No monitor files found in", log_dir)
        return

    dfs = []
    for f in monitor_files:
        # Skip the first row which is a JSON comment
        df = pd.read_csv(os.path.join(log_dir, f), skiprows=1)
        dfs.append(df)
    
    # Concatenate all if there are multiple environments (make_vec_env with n_envs=4 will create 4 files, or 1 file if vectorized internally differently, stable-baselines3 creates 1 file per env)
    df = pd.concat(dfs, ignore_index=True)
    
    # Sort by time to get a realistic curve across all parallel envs
    df.sort_values("t", inplace=True)
    df.reset_index(drop=True, inplace=True)

    # Compute rolling mean (window size of 100 episodes)
    window_size = 100
    df['r_smoothed'] = df['r'].rolling(window=window_size, min_periods=1).mean()
    
    # Plot
    plt.figure(figsize=(10, 6))
    plt.plot(df.index, df['r'], alpha=0.3, color='blue', label='Episodic Reward')
    plt.plot(df.index, df['r_smoothed'], color='darkblue', linewidth=2, label=f'Smoothed (window={window_size})')
    
    plt.title("PPO Agent Training Convergence: Episodic Rewards")
    plt.xlabel("Episodes")
    plt.ylabel("Reward")
    plt.legend()
    plt.grid(True, linestyle='--', alpha=0.7)
    
    output_path = os.path.join(log_dir, "training_curve.png")
    plt.savefig(output_path, dpi=150, bbox_inches='tight')
    print("Training curve saved to", output_path)

if __name__ == "__main__":
    main()
